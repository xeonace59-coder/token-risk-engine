import { assessRisk } from '../src/services/risk-engine.js';
import { ScanType } from '../src/types/index.js';

describe('Risk Engine (Heuristic)', () => {
  const target = '0x123456789abcdef123456789abcdef1234567890';
  const scanType: ScanType = 'address';

  it('generates riskScore between 0 and 100', () => {
    const result = assessRisk(target, scanType);
    expect(result.riskScore).toBeGreaterThanOrEqual(0);
    expect(result.riskScore).toBeLessThanOrEqual(100);
    expect(Number.isInteger(result.riskScore)).toBe(true);
  });

  it('generates valid riskLevel', () => {
    const result = assessRisk(target, scanType);
    const validLevels = ['low', 'medium', 'high', 'critical'] as const;
    expect(validLevels).toContain(result.riskLevel);
  });

  it('includes details array', () => {
    const result = assessRisk(target, scanType);
    expect(Array.isArray(result.details)).toBe(true);
    expect(result.details.length).toBeGreaterThanOrEqual(1);
  });

  it('includes ISO 8601 timestamp', () => {
    const result = assessRisk(target, scanType);
    expect(result.timestamp).toMatch(/^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}/);
  });

  it('includes original target in response', () => {
    const result = assessRisk(target, scanType);
    expect(result.target).toBe(target);
  });

  it('produces different scanIds for the same target (non-deterministic ID)', () => {
    const result1 = assessRisk(target, scanType);
    const result2 = assessRisk(target, scanType);
    expect(result1.scanId).not.toBe(result2.scanId);
  });
});
