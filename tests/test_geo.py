"""Pure unit tests for the geo helpers (no database, no network)."""

from __future__ import annotations

import unittest

from bot.geo import (
    MAX_RADIUS_M,
    MIN_RADIUS_M,
    bounding_box,
    clamp_radius,
    format_distance,
    haversine_m,
    valid_coordinates,
)

# Adrar city centre, the reference point of the catalog.
ADRAR_LAT = 27.8743
ADRAR_LON = -0.2939


class FormatDistanceTests(unittest.TestCase):
    def test_metres_below_one_kilometre(self) -> None:
        self.assertEqual(format_distance(350), "350 م")
        self.assertEqual(format_distance(0), "0 م")
        self.assertEqual(format_distance(999), "999 م")
        self.assertEqual(format_distance(349.6), "350 م")

    def test_kilometres(self) -> None:
        self.assertEqual(format_distance(1000), "1.0 كم")
        self.assertEqual(format_distance(1234), "1.2 كم")
        self.assertEqual(format_distance(15_400), "15 كم")
        self.assertEqual(format_distance(120_000), "120 كم")

    def test_english_units(self) -> None:
        self.assertEqual(format_distance(350, "en"), "350 m")
        self.assertEqual(format_distance(1234, "en"), "1.2 km")

    def test_unknown_language_falls_back_to_arabic(self) -> None:
        self.assertEqual(format_distance(350, "fr"), "350 م")

    def test_missing_or_invalid_values(self) -> None:
        self.assertEqual(format_distance(None), "—")
        self.assertEqual(format_distance(-5), "—")
        self.assertEqual(format_distance(float("nan")), "—")
        self.assertEqual(format_distance(float("inf")), "—")


class HaversineTests(unittest.TestCase):
    def test_zero_distance(self) -> None:
        self.assertEqual(haversine_m(ADRAR_LAT, ADRAR_LON, ADRAR_LAT, ADRAR_LON), 0.0)

    def test_one_hundredth_degree_of_latitude(self) -> None:
        # 0.01° of latitude is roughly 1.11 km anywhere on the globe.
        distance = haversine_m(ADRAR_LAT, ADRAR_LON, ADRAR_LAT + 0.01, ADRAR_LON)
        self.assertAlmostEqual(distance, 1112, delta=15)

    def test_is_symmetric(self) -> None:
        there = haversine_m(ADRAR_LAT, ADRAR_LON, 27.9, -0.25)
        back = haversine_m(27.9, -0.25, ADRAR_LAT, ADRAR_LON)
        self.assertAlmostEqual(there, back, places=6)

    def test_longitude_degrees_are_shorter_at_this_latitude(self) -> None:
        along_lat = haversine_m(ADRAR_LAT, ADRAR_LON, ADRAR_LAT + 0.01, ADRAR_LON)
        along_lon = haversine_m(ADRAR_LAT, ADRAR_LON, ADRAR_LAT, ADRAR_LON + 0.01)
        self.assertLess(along_lon, along_lat)


class BoundingBoxTests(unittest.TestCase):
    def test_box_contains_the_centre_and_radius(self) -> None:
        min_lat, max_lat, min_lon, max_lon = bounding_box(ADRAR_LAT, ADRAR_LON, 5000)
        self.assertLess(min_lat, ADRAR_LAT)
        self.assertGreater(max_lat, ADRAR_LAT)
        self.assertLess(min_lon, ADRAR_LON)
        self.assertGreater(max_lon, ADRAR_LON)
        # A point 1 km away must still be inside the pre-filter box.
        self.assertTrue(min_lat <= ADRAR_LAT + 0.009 <= max_lat)
        self.assertTrue(min_lon <= ADRAR_LON + 0.009 <= max_lon)

    def test_box_is_larger_than_the_radius_for_longitude(self) -> None:
        min_lat, max_lat, min_lon, max_lon = bounding_box(ADRAR_LAT, ADRAR_LON, 5000)
        self.assertGreater(max_lon - min_lon, max_lat - min_lat)

    def test_box_is_clamped_to_the_globe(self) -> None:
        min_lat, max_lat, min_lon, max_lon = bounding_box(89.99, 179.99, 50_000)
        self.assertGreaterEqual(min_lat, -90.0)
        self.assertLessEqual(max_lat, 90.0)
        self.assertGreaterEqual(min_lon, -180.0)
        self.assertLessEqual(max_lon, 180.0)


class RadiusTests(unittest.TestCase):
    def test_clamp_radius(self) -> None:
        self.assertEqual(clamp_radius(0), float(MIN_RADIUS_M))
        self.assertEqual(clamp_radius(-10), float(MIN_RADIUS_M))
        self.assertEqual(clamp_radius(10_000_000), float(MAX_RADIUS_M))
        self.assertEqual(clamp_radius(2500), 2500.0)


class CoordinatesTests(unittest.TestCase):
    def test_valid_coordinates(self) -> None:
        self.assertTrue(valid_coordinates(ADRAR_LAT, ADRAR_LON))
        self.assertTrue(valid_coordinates("27.8743", "-0.2939"))

    def test_invalid_coordinates(self) -> None:
        self.assertFalse(valid_coordinates(None, ADRAR_LON))
        self.assertFalse(valid_coordinates(ADRAR_LAT, None))
        self.assertFalse(valid_coordinates(91, ADRAR_LON))
        self.assertFalse(valid_coordinates(ADRAR_LAT, 181))
        self.assertFalse(valid_coordinates(0, 0))
        self.assertFalse(valid_coordinates(float("nan"), ADRAR_LON))
        self.assertFalse(valid_coordinates("not-a-number", ADRAR_LON))


if __name__ == "__main__":
    unittest.main()
