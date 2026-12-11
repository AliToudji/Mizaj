import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { isApiError } from '../src/errors.js';
import { parseBbox } from '../src/routes/geo.js';
import { clusterCellDegrees, haversineMeters } from '../src/services/geo.js';

const EARTH_CIRCUMFERENCE = 2 * Math.PI * 6_371_008.8;

describe('haversineMeters', () => {
  test('returns zero for identical points', () => {
    assert.equal(haversineMeters(27.8743, -0.2939, 27.8743, -0.2939), 0);
  });

  test('one degree of latitude is a 360th of the great circle', () => {
    const metres = haversineMeters(0, 0, 1, 0);
    assert.ok(Math.abs(metres - EARTH_CIRCUMFERENCE / 360) < 1, `unexpected: ${metres}`);
  });

  test('one degree of longitude shrinks with latitude', () => {
    const equator = haversineMeters(0, 0, 0, 1);
    const adrar = haversineMeters(27.8743, 0, 27.8743, 1);
    assert.ok(adrar < equator);
    assert.ok(Math.abs(adrar - equator * Math.cos((27.8743 * Math.PI) / 180)) < 5);
  });

  test('is symmetric and additive enough for Adrar distances', () => {
    // Adrar → Timimoun is roughly 163 km.
    const forward = haversineMeters(27.8743, -0.2939, 29.2639, 0.2306);
    const backward = haversineMeters(29.2639, 0.2306, 27.8743, -0.2939);
    assert.equal(Math.round(forward), Math.round(backward));
    assert.ok(forward > 160_000 && forward < 166_000, `unexpected: ${forward}`);
  });

  test('matches a known short distance', () => {
    // 0.001 degrees of latitude ≈ 111.2 m.
    const metres = haversineMeters(27.874, -0.294, 27.875, -0.294);
    assert.ok(Math.abs(metres - 111.19) < 1, `unexpected: ${metres}`);
  });
});

describe('clusterCellDegrees', () => {
  test('halves the cell for every zoom level', () => {
    const low = clusterCellDegrees(10);
    const high = clusterCellDegrees(11);
    assert.ok(Math.abs(low / high - 2) < 1e-9);
  });

  test('clamps extreme zoom levels to a usable range', () => {
    assert.equal(clusterCellDegrees(3), 5);
    assert.equal(clusterCellDegrees(20), 0.0005);
    assert.equal(clusterCellDegrees(0), 5);
    assert.equal(clusterCellDegrees(99), 0.0005);
  });
});

describe('parseBbox', () => {
  test('accepts minLng,minLat,maxLng,maxLat', () => {
    assert.deepEqual(parseBbox('-0.5,27.5,0.5,28.5'), {
      minLng: -0.5,
      minLat: 27.5,
      maxLng: 0.5,
      maxLat: 28.5,
    });
  });

  test('tolerates whitespace', () => {
    assert.deepEqual(parseBbox(' -0.5 , 27.5 , 0.5 , 28.5 '), {
      minLng: -0.5,
      minLat: 27.5,
      maxLng: 0.5,
      maxLat: 28.5,
    });
  });

  test('rejects malformed boxes', () => {
    const invalid = ['', '-0.5,27.5,0.5', '-0.5,27.5,0.5,28.5,1', 'a,b,c,d', ',,,', '1,2,3,'];
    for (const raw of invalid) {
      assert.throws(
        () => parseBbox(raw),
        (error: unknown) => isApiError(error) && error.code === 'invalid_bbox',
        `expected ${JSON.stringify(raw)} to be rejected`,
      );
    }
  });

  test('rejects out-of-range and inverted boxes', () => {
    const invalid = ['-181,27.5,0.5,28.5', '-0.5,-91,0.5,28.5', '-0.5,27.5,181,28.5', '0.5,27.5,-0.5,28.5', '-0.5,28.5,0.5,27.5', '0.5,27.5,0.5,28.5'];
    for (const raw of invalid) {
      assert.throws(
        () => parseBbox(raw),
        (error: unknown) => isApiError(error) && error.code === 'invalid_bbox',
        `expected ${JSON.stringify(raw)} to be rejected`,
      );
    }
  });
});
