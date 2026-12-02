"""TF-IDF + cosine baseline recommender and K-Means evaluation over the existing messages.

* Items: every Turkish message, and every Persian message (indexed by its Persian text
  and its Turkish meaning). Texts are never modified — only ids are recommended.
* Analyzer: character n-grams (2..4) of " " + token + " " over the shared `common.tokenize`,
  re-implemented in lib/ml/tfidf.ts (parity fixture: tests/fixtures/recommend/tfidf_cases.json).
* K-Means is *evaluated* on frozen multilingual MiniLM embeddings (k = 2..10, silhouette),
  because 99 short sentences are a very small dataset. See ml/evaluation/recommend_metrics.json.

Outputs:
  public/models/recommend/tfidf.json      vocabulary + idf (browser baseline for free-text queries)
  ml/evaluation/recommend_metrics.json
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from sklearn.cluster import KMeans
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics import silhouette_score

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import DATA, EVAL, FIXTURES, PUBLIC_MODELS, load_messages, tokenize  # noqa: E402


def analyzer(text: str) -> list[str]:
    grams = []
    for tok in tokenize(text):
        if len(tok) == 1 and not tok.isalnum():
            continue
        p = f" {tok} "
        for n in (2, 3, 4):
            grams.extend(p[i : i + n] for i in range(len(p) - n + 1))
    return grams


def items():
    db = load_messages()
    out = []
    for m in db["turkish"]:
        out.append({"key": f"tr:{m['id']}", "lang": "tr", "index_text": [m["text"]]})
    for m in db["farsi"]:
        out.append({"key": f"fa:{m['id']}", "lang": "fa", "index_text": [m["text"], m["meaning"]]})
    return out


def main() -> None:
    its = items()
    docs = [" ".join(i["index_text"]) for i in its]
    vec = TfidfVectorizer(analyzer=analyzer, sublinear_tf=True, smooth_idf=True, norm="l2", min_df=1)
    X = vec.fit_transform(docs)
    vocab = {k: int(v) for k, v in sorted(vec.vocabulary_.items(), key=lambda kv: kv[1])}
    idf = [round(float(x), 6) for x in vec.idf_]
    out_dir = PUBLIC_MODELS / "recommend"
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "tfidf.json").write_text(
        json.dumps({"version": 1, "keys": [i["key"] for i in its], "vocab": list(vocab.keys()), "idf": idf,
                    "docs": [[[int(j), round(float(v), 6)] for j, v in zip(X[r].indices, X[r].data)] for r in range(X.shape[0])]},
                   ensure_ascii=False, separators=(",", ":"))
    )

    # parity fixture for the TypeScript implementation
    queries = ["gülüşün", "yıldız gibi", "سکوت", "huzur ve ışık", "Sen özelsin.", "", "!!!", "GECE gökyüzü"]
    cases = []
    for q in queries:
        qv = vec.transform([q])
        sims = (X @ qv.T).toarray().ravel()
        top = np.argsort(-sims, kind="stable")[:5]
        cases.append({"query": q, "grams": analyzer(q), "top": [[its[t]["key"], round(float(sims[t]), 6)] for t in top]})
    (FIXTURES / "recommend").mkdir(parents=True, exist_ok=True)
    (FIXTURES / "recommend" / "tfidf_cases.json").write_text(json.dumps(cases, ensure_ascii=False, indent=1))

    # cross-lingual sanity metric: retrieve each Persian message from its Turkish meaning
    db = load_messages()
    fa_keys = [f"fa:{m['id']}" for m in db["farsi"]]
    fa_only = TfidfVectorizer(analyzer=analyzer, sublinear_tf=True).fit([m["text"] for m in db["farsi"]] + [m["meaning"] for m in db["farsi"]])
    F = fa_only.transform([m["text"] for m in db["farsi"]])
    Q = fa_only.transform([m["meaning"] for m in db["farsi"]])
    ranks = []
    S = (Q @ F.T).toarray()
    for i in range(len(fa_keys)):
        order = np.argsort(-S[i], kind="stable")
        ranks.append(int(np.where(order == i)[0][0]) + 1)
    ranks = np.array(ranks)
    metrics = {
        "items": len(its),
        "tfidf_vocab": len(vocab),
        "crosslingual_meaning_to_persian": {
            "method": "tfidf",
            "n": int(len(ranks)),
            "recall@1": float(np.mean(ranks <= 1)),
            "recall@5": float(np.mean(ranks <= 5)),
            "mrr": float(np.mean(1 / ranks)),
            "chance_recall@1": 1 / len(ranks),
        },
    }

    teacher = DATA / "tone" / "teacher_messages.npy"
    if teacher.exists():
        E = np.load(teacher)  # rows: 55 TR texts, 44 FA texts, 44 FA meanings (see teacher_embed.message_texts)
        ntr, nfa = len(db["turkish"]), len(db["farsi"])
        Etr, Efa, Emean = E[:ntr], E[ntr : ntr + nfa], E[ntr + nfa :]
        S = Emean @ Efa.T
        r = np.array([int(np.where(np.argsort(-S[i], kind="stable") == i)[0][0]) + 1 for i in range(nfa)])
        metrics["crosslingual_meaning_to_persian_teacher"] = {
            "method": "multilingual MiniLM (frozen)", "n": int(nfa),
            "recall@1": float(np.mean(r <= 1)), "recall@5": float(np.mean(r <= 5)), "mrr": float(np.mean(1 / r)),
        }
        Z = np.concatenate([Etr, Efa])
        km = {}
        for k in range(2, 11):
            labels = KMeans(n_clusters=k, n_init=20, random_state=13).fit_predict(Z)
            km[str(k)] = {"silhouette_cosine": float(silhouette_score(Z, labels, metric="cosine")),
                          "cluster_sizes": sorted(np.bincount(labels).tolist(), reverse=True)}
        # The sky needs a handful of readable constellations, so k is chosen within 4..8 (fixed a priori);
        # the global optimum over 2..10 is reported too.
        best_k = max((k for k in km if 4 <= int(k) <= 8), key=lambda k: km[k]["silhouette_cosine"])
        global_k = max(km, key=lambda k: km[k]["silhouette_cosine"])
        metrics["kmeans"] = {
            "n_items": int(len(Z)),
            "space": "multilingual MiniLM sentence embeddings (TR texts + FA texts)",
            "by_k": km,
            "best_k_by_silhouette_overall": int(global_k),
            "chosen_k_in_4_to_8": int(best_k),
            "decision_rule": "use clusters for constellation grouping only if best silhouette >= 0.10; otherwise keep nearest-neighbour recommendations only",
        }
        use = km[best_k]["silhouette_cosine"] >= 0.10
        metrics["kmeans"]["used"] = bool(use)
        if use:
            labels = KMeans(n_clusters=int(best_k), n_init=20, random_state=13).fit_predict(Z)
            keys = [f"tr:{m['id']}" for m in db["turkish"]] + fa_keys
            lang = np.array([0] * ntr + [1] * nfa)
            metrics["kmeans"]["language_mix_per_cluster"] = [
                {"tr": int(((labels == c) & (lang == 0)).sum()), "fa": int(((labels == c) & (lang == 1)).sum())} for c in range(int(best_k))
            ]
            (out_dir / "clusters.json").write_text(json.dumps({"k": int(best_k), "assign": dict(zip(keys, map(int, labels)))}))

    EVAL.mkdir(parents=True, exist_ok=True)
    (EVAL / "recommend_metrics.json").write_text(json.dumps(metrics, indent=1))
    print(json.dumps(metrics, indent=1)[:3000])


if __name__ == "__main__":
    main()
