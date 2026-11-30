"""Midnight student encoder: hashed-subword embeddings -> BiLSTM -> additive attention.

Two heads share one encoder:
  * tone:      2 logits (heavy / soft polarity)                         -> supervised, CE
  * embedding: 384-d, L2-normalised, distilled from multilingual MiniLM -> cosine loss

The browser gets one small ONNX file that powers both the optional tone-based
atmosphere and the neural semantic search over the existing messages.
"""
from __future__ import annotations

import torch
from torch import nn
from torch.nn.utils.rnn import pack_padded_sequence, pad_packed_sequence


class StudentEncoder(nn.Module):
    def __init__(self, buckets: int, dim: int = 96, hidden: int = 128, teacher_dim: int = 384, dropout: float = 0.25):
        super().__init__()
        self.emb = nn.Embedding(buckets + 1, dim, padding_idx=0)
        nn.init.normal_(self.emb.weight, std=0.05)
        with torch.no_grad():
            self.emb.weight[0].zero_()
        self.drop = nn.Dropout(dropout)
        self.lstm = nn.LSTM(dim, hidden, batch_first=True, bidirectional=True)
        self.att = nn.Sequential(nn.Linear(2 * hidden, 96), nn.Tanh(), nn.Linear(96, 1, bias=False))
        self.tone = nn.Sequential(nn.Dropout(dropout), nn.Linear(2 * hidden, 2))
        self.proj = nn.Sequential(nn.Linear(2 * hidden, 512), nn.GELU(), nn.Linear(512, teacher_dim))

    def word_vectors(self, ids: torch.Tensor) -> torch.Tensor:
        # ids: [B, T, F] -> mean of the token's hashed feature embeddings: [B, T, D]
        e = self.emb(ids)
        cnt = (ids > 0).sum(-1, keepdim=True).clamp(min=1).to(e.dtype)
        return e.sum(2) / cnt

    def encode(self, ids: torch.Tensor, lengths: torch.Tensor | None = None):
        x = self.drop(self.word_vectors(ids))
        T = x.shape[1]
        if lengths is not None and self.training:
            packed = pack_padded_sequence(x, lengths.cpu(), batch_first=True, enforce_sorted=False)
            h, _ = self.lstm(packed)
            h, _ = pad_packed_sequence(h, batch_first=True, total_length=T)
        else:
            h, _ = self.lstm(x)
        scores = self.att(h).squeeze(-1)  # [B, T]
        if lengths is not None:
            mask = torch.arange(T, device=ids.device)[None, :] < lengths[:, None]
            scores = scores.masked_fill(~mask, -1e4)
        w = torch.softmax(scores, dim=-1)
        pooled = (h * w.unsqueeze(-1)).sum(1)
        return pooled, w

    def forward(self, ids: torch.Tensor, lengths: torch.Tensor | None = None):
        pooled, w = self.encode(ids, lengths)
        logits = self.tone(pooled)
        emb = nn.functional.normalize(self.proj(pooled), dim=-1)
        return logits, emb, w


class ExportWrapper(nn.Module):
    """Batch-1, unpadded inference graph used for ONNX export (no packing ops)."""

    def __init__(self, m: StudentEncoder):
        super().__init__()
        self.m = m

    def forward(self, ids: torch.Tensor):
        logits, emb, w = self.m(ids, None)
        return torch.softmax(logits, dim=-1), emb, w
