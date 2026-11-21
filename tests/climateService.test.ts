import { ClimateService } from '../src/domains/analytics/ClimateService';

describe('GraphQL ClimateService', () => {
  it('translates WMO weather codes and evaluates pest activity impact', () => {
    expect(ClimateService.getWeatherDescription(0)).toBe('Clear Sky');
    expect(ClimateService.getWeatherDescription(3)).toBe('Overcast');
    expect(ClimateService.getWeatherDescription(51)).toBe('Drizzle');
    expect(ClimateService.getWeatherDescription(71)).toBe('Snow / Freezing Precipitation');
    expect(ClimateService.getWeatherDescription(80)).toBe('Rain Showers');
    expect(ClimateService.getWeatherDescription(96)).toBe('Thunderstorm');

    const impact = ClimateService.evaluatePestImpact(88, 75, 0.3, 18);
    expect(impact).toContain('Excessive heat');
    expect(impact).toContain('High relative humidity');
    expect(impact).toContain('Recent precipitation');
    expect(impact).toContain('High winds');

    const fallback = ClimateService.getFallbackClimate(40.71, -74.0);
    expect(fallback.latitude).toBe(40.71);
    expect(fallback.source).toBe('offline-ambient-fallback');
  });
});
