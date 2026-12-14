import assert from 'node:assert/strict';
import test from 'node:test';
import { buildAdenSeedDataset } from '../../lib/seedData';
import {
  ADEN_TERMINAL_QUAY_COORDS,
  buildVesselSimulationTracks,
  computeBearingDegrees,
  evaluateTrackAtTimeline,
  formatSimulationClockOffset,
  interpolateTrackPosition,
  isPointInAdenLandZone,
  toLeafletLatLng,
  validateAndSnapSeaCoordinate,
} from './vesselSimulationLogic';

test('computeBearingDegrees and interpolateTrackPosition compute accurate headings and positions', () => {
  const from = { lat: 12.7, lng: 44.9 };
  const north = { lat: 12.8, lng: 44.9 };
  const east = { lat: 12.7, lng: 45.0 };

  assert.equal(computeBearingDegrees(from, north), 0);
  const eastBearing = computeBearingDegrees(from, east);
  assert.ok(eastBearing >= 89 && eastBearing <= 91);

  const mid = interpolateTrackPosition([from, east], 0.5);
  assert.ok(Math.abs(mid.position.lat - 12.7) < 0.001);
  assert.ok(Math.abs(mid.position.lng - 44.95) < 0.001);
  assert.ok(mid.headingDegrees >= 89 && mid.headingDegrees <= 91);
});

test('coordinate ordering & sea-only validator snaps inland/swapped points onto water channels', () => {
  // Swapped [lng, lat] in Gulf of Aden gets auto-corrected into [lat, lng]
  const swapped = toLeafletLatLng({ lat: 44.9745, lng: 12.7855 });
  assert.ok(Math.abs(swapped[0] - 12.7855) < 0.0001);
  assert.ok(Math.abs(swapped[1] - 44.9745) < 0.0001);

  // Inland point on Tawahi / Crater headland must be detected as land and snapped back to water
  const inlandTawahi = { lat: 12.775, lng: 45.0 };
  assert.equal(isPointInAdenLandZone(inlandTawahi), true);
  const snapped = validateAndSnapSeaCoordinate(inlandTawahi);
  assert.equal(isPointInAdenLandZone(snapped), false);

  // Verify seeded terminal berth water-side coordinates are not on land
  assert.equal(isPointInAdenLandZone(ADEN_TERMINAL_QUAY_COORDS.ACT), false);
  assert.equal(isPointInAdenLandZone(ADEN_TERMINAL_QUAY_COORDS.MW), false);
  assert.equal(isPointInAdenLandZone(ADEN_TERMINAL_QUAY_COORDS.OH), false);

  const seed = buildAdenSeedDataset();
  for (const term of seed.terminals) {
    assert.equal(isPointInAdenLandZone(term.coordinates), false);
  }
  for (const berth of seed.berths) {
    assert.equal(isPointInAdenLandZone(berth.coordinates), false);
  }
});

test('round-trip simulation supports Inbound -> Alongside Berth dwell -> Outbound with flipped bow heading', () => {
  const seed = buildAdenSeedDataset();
  const tracks = buildVesselSimulationTracks({
    vessels: seed.vessels,
    voyages: seed.voyages,
    portCalls: seed.portCalls,
    terminals: seed.terminals,
    berths: seed.berths,
    isPublicSafe: false,
  });

  // All 5 seeded vessels present for internal staff
  assert.equal(tracks.length, 5);

  const inboundRoundTrip = tracks.find((t) => t.vesselId === 'vsl-cmacgm-crater');
  assert.ok(inboundRoundTrip);
  assert.equal(inboundRoundTrip.voyageNumber, 'CMA-GX-227');
  assert.equal(inboundRoundTrip.agentNameEn, 'Bab Al-Mandab Shipping & Brokerage');

  // Phase 1: Inbound to Berth (t = 0.0 -> 0.44)
  const frameStart = evaluateTrackAtTimeline(inboundRoundTrip, 0);
  const frameFairwayIn = evaluateTrackAtTimeline(inboundRoundTrip, 0.35);
  const frameInnerBerthIn = evaluateTrackAtTimeline(inboundRoundTrip, 0.44);
  assert.equal(frameStart.voyageLegStatus, 'inbound_to_berth');
  assert.equal(frameStart.voyageLegLabelEn, 'Inbound to Berth');
  assert.equal(frameStart.visualCategory, 'in_transit');
  assert.ok(frameStart.speedKnots > 10);
  assert.equal(frameFairwayIn.voyageLegStatus, 'inbound_to_berth');

  // Phase 2: Alongside Berth dwell (t = 0.52)
  const frameDwell = evaluateTrackAtTimeline(inboundRoundTrip, 0.52);
  assert.equal(frameDwell.voyageLegStatus, 'alongside_berth');
  assert.equal(frameDwell.voyageLegLabelEn, 'Alongside Berth');
  assert.equal(frameDwell.visualCategory, 'berthed');
  assert.equal(frameDwell.speedKnots, 0);
  assert.ok(Math.abs(frameDwell.position.lat - ADEN_TERMINAL_QUAY_COORDS.ACT.lat) < 0.01);
  assert.ok(Math.abs(frameDwell.position.lng - ADEN_TERMINAL_QUAY_COORDS.ACT.lng) < 0.01);

  // Phase 3: Outbound / Departing reversing back out channel with flipped heading
  const frameInnerBerthOut = evaluateTrackAtTimeline(inboundRoundTrip, 0.625);
  const frameFairwayOut = evaluateTrackAtTimeline(inboundRoundTrip, 0.68);
  const frameOutboundEnd = evaluateTrackAtTimeline(inboundRoundTrip, 1.0);
  assert.equal(frameInnerBerthOut.voyageLegStatus, 'outbound_departing');
  assert.equal(frameInnerBerthOut.voyageLegLabelEn, 'Outbound / Departing');
  assert.equal(frameInnerBerthOut.visualCategory, 'in_transit');
  assert.ok(frameInnerBerthOut.speedKnots > 5);
  assert.equal(frameOutboundEnd.visualCategory, 'departed');

  // Verify near-180° bow reversal on inner turning basin approach vs departure
  const innerDiff = Math.abs(
    ((frameInnerBerthOut.headingDegrees - frameInnerBerthIn.headingDegrees + 360) % 360) - 180
  );
  assert.ok(
    innerDiff < 25,
    `Expected ~180° inner-channel reversal (${frameInnerBerthIn.headingDegrees}° vs ${frameInnerBerthOut.headingDegrees}°)`
  );

  // Verify exact 180° bow reversal on north/south fairway spine (000° North in vs 180° South out)
  const fairwayDiff = Math.abs(
    ((frameFairwayOut.headingDegrees - frameFairwayIn.headingDegrees + 360) % 360) - 180
  );
  assert.ok(
    fairwayDiff < 25,
    `Expected ~180° fairway reversal (${frameFairwayIn.headingDegrees}° vs ${frameFairwayOut.headingDegrees}°)`
  );

  // Every sampled frame across all vessels must stay off land
  for (const track of tracks) {
    for (const sampleT of [0, 0.25, 0.5, 0.75, 1]) {
      const f = evaluateTrackAtTimeline(track, sampleT);
      assert.equal(
        isPointInAdenLandZone(f.position),
        false,
        `${track.vesselName} landed on shore at t=${sampleT}`
      );
    }
  }

  // Anchorage round-trip check
  const anchoredTrack = tracks.find((t) => t.vesselId === 'vsl-msc-mandab');
  assert.ok(anchoredTrack);
  assert.equal(evaluateTrackAtTimeline(anchoredTrack, 0).visualCategory, 'anchored');
  assert.equal(evaluateTrackAtTimeline(anchoredTrack, 0.35).voyageLegStatus, 'inbound_to_berth');
  assert.equal(evaluateTrackAtTimeline(anchoredTrack, 0.65).voyageLegStatus, 'alongside_berth');
  assert.equal(evaluateTrackAtTimeline(anchoredTrack, 0.88).voyageLegStatus, 'outbound_departing');
});

test('buildVesselSimulationTracks enforces Public View Protection by filtering non-public vessels and stripping commercial fields', () => {
  const seed = buildAdenSeedDataset();
  const publicTracks = buildVesselSimulationTracks({
    vessels: seed.vessels,
    voyages: seed.voyages,
    portCalls: seed.portCalls,
    terminals: seed.terminals,
    berths: seed.berths,
    isPublicSafe: true,
  });

  // MT Aden Meridian has isPublicSchedule === false and must be excluded
  assert.equal(publicTracks.length, 4);
  assert.equal(
    publicTracks.some((t) => t.vesselId === 'vsl-aden-meridian'),
    false
  );

  for (const track of publicTracks) {
    assert.equal(track.isPublicSafe, true);
    assert.equal(track.agentNameEn, undefined);
    assert.equal(track.cargoSummaryMt, undefined);
    assert.equal(track.containersCount, undefined);
    assert.equal(track.berthCode, undefined);

    const frame = evaluateTrackAtTimeline(track, 0.5);
    assert.equal(frame.agentNameEn, undefined);
    assert.equal(frame.cargoSummaryMt, undefined);
    assert.equal(frame.containersCount, undefined);
    assert.equal(frame.berthCode, undefined);
  }

  assert.equal(formatSimulationClockOffset(0), 'T+00h 00m');
  assert.equal(formatSimulationClockOffset(0.5), 'T+06h 00m');
  assert.equal(formatSimulationClockOffset(1), 'T+12h 00m');
});
