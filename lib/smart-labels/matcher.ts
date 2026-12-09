import { normalizeApartment, normalizeText } from '@/lib/smart-labels/interpreter';
import type {
  MatchClassification,
  ResidentMatchCandidate,
  ResidentMatchResponse,
} from '@/lib/smart-labels/types';

export interface ResidentRecordForMatch {
  id: string;
  name: string;
  apartmentId: string;
  apartmentNumber: string;
  active: boolean;
}

export function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[n];
}

export function nameSimilarity(queryName: string, residentName: string): number {
  const a = normalizeText(queryName);
  const b = normalizeText(residentName);
  if (!a || !b) return 0;
  if (a === b) return 1;

  const aTokens = a.split(' ').filter((t) => t.length >= 2);
  const bTokens = b.split(' ').filter((t) => t.length >= 2);
  if (aTokens.length === 0 || bTokens.length === 0) return 0;

  // Token overlap (handles abbreviated or partial names like "Maria S." vs "Maria Silva")
  let matchedTokens = 0;
  for (const at of aTokens) {
    const exactOrPrefix = bTokens.some(
      (bt) =>
        bt === at ||
        (at.length === 1 && bt.startsWith(at)) ||
        (at.length >= 3 && levenshteinDistance(at, bt) <= 1)
    );
    if (exactOrPrefix) matchedTokens += 1;
  }
  const tokenScore = matchedTokens / Math.max(aTokens.length, 1);

  const dist = levenshteinDistance(a, b);
  const maxLen = Math.max(a.length, b.length);
  const levScore = Math.max(0, 1 - dist / maxLen);

  return Math.max(tokenScore * 0.9, levScore);
}

export function matchResidents(
  query: { recipientName?: string; apartment?: string },
  residents: ResidentRecordForMatch[]
): ResidentMatchResponse {
  const activeResidents = residents.filter((r) => r.active);
  const qName = query.recipientName?.trim() ?? '';
  const qApt = query.apartment ? normalizeApartment(query.apartment) : '';

  if (!qName && !qApt) {
    return { classification: 'none', candidates: [] };
  }

  const scored: ResidentMatchCandidate[] = [];

  for (const r of activeResidents) {
    let score = 0;
    const reasons: string[] = [];

    const rApt = normalizeApartment(r.apartmentNumber);
    const aptMatches = Boolean(qApt && rApt && qApt === rApt);
    const aptDiverges = Boolean(qApt && rApt && qApt !== rApt);

    if (aptMatches) {
      score += 35;
      reasons.push(`Apartamento ${r.apartmentNumber} exato`);
    } else if (aptDiverges) {
      score -= 15;
      reasons.push(`Apartamento divergente (${r.apartmentNumber})`);
    }

    if (qName) {
      const normQ = normalizeText(qName);
      const normR = normalizeText(r.name);
      if (normQ === normR) {
        score += 65;
        reasons.push('Nome completo exato');
      } else {
        const sim = nameSimilarity(qName, r.name);
        if (sim >= 0.85) {
          score += 55;
          reasons.push('Alta similaridade de nome');
        } else if (sim >= 0.65) {
          score += 40;
          reasons.push('Similaridade parcial de nome');
        } else if (sim >= 0.45) {
          score += 20;
          reasons.push('Correspondência fraca de nome');
        }
      }
    }

    const clamped = Math.max(0, Math.min(100, Math.round(score)));
    if (clamped >= 35) {
      scored.push({
        residentId: r.id,
        name: r.name,
        apartmentId: r.apartmentId,
        apartmentNumber: r.apartmentNumber,
        score: clamped,
        reasons,
        classification: 'probable',
      });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  const topCandidates = scored.slice(0, 5);

  if (topCandidates.length === 0) {
    return { classification: 'none', candidates: [] };
  }

  const best = topCandidates[0];
  const second = topCandidates[1];
  const margin = second ? best.score - second.score : 100;

  let overall: MatchClassification;
  if (second && margin < 12 && best.score >= 50) {
    overall = 'ambiguous';
  } else if (best.score >= 85 && margin >= 15) {
    overall = 'strong';
  } else if (best.score >= 50) {
    overall = 'probable';
  } else {
    overall = 'none';
  }

  const classified = topCandidates.map((c, idx) => ({
    ...c,
    classification: idx === 0 ? overall : ('probable' as MatchClassification),
  }));

  return {
    classification: overall,
    candidates: classified,
    ...(overall === 'strong'
      ? {
          preselectedResidentId: best.residentId,
          preselectedApartmentId: best.apartmentId,
        }
      : {}),
  };
}
