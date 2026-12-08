"""Geospatial helpers shared by the repository and the location handlers.

PostGIS is not installed in the catalog database, so distance maths is done
with plain SQL/JavaScript-free trigonometry. The functions here stay pure so
they can be unit tested without a database or a network.
"""

from __future__ import annotations

import math

from .i18n import t

# Mean Earth radius (IUGG) in metres.
EARTH_RADIUS_M = 6_371_008.8
# Metres per degree of latitude, close enough for a cheap bounding box.
METERS_PER_DEGREE_LAT = 111_320.0
# Hard bounds for a nearby search, keeps runaway queries out of the database.
MIN_RADIUS_M = 100
MAX_RADIUS_M = 50_000


def valid_coordinates(
    latitude: float | None,
    longitude: float | None,
) -> bool:
    """Return True when both values look like WGS84 coordinates."""

    if latitude is None or longitude is None:
        return False
    try:
        lat = float(latitude)
        lon = float(longitude)
    except (TypeError, ValueError):
        return False
    if math.isnan(lat) or math.isnan(lon):
        return False
    if math.isinf(lat) or math.isinf(lon):
        return False
    if not -90.0 <= lat <= 90.0:
        return False
    if not -180.0 <= lon <= 180.0:
        return False
    # (0, 0) is the "null island" sentinel used by bad imports.
    return not (lat == 0.0 and lon == 0.0)


def haversine_m(
    latitude_a: float,
    longitude_a: float,
    latitude_b: float,
    longitude_b: float,
) -> float:
    """Great-circle distance between two points, in metres."""

    phi_a = math.radians(float(latitude_a))
    phi_b = math.radians(float(latitude_b))
    delta_phi = phi_b - phi_a
    delta_lambda = math.radians(float(longitude_b) - float(longitude_a))
    inner = (
        math.sin(delta_phi / 2) ** 2
        + math.cos(phi_a) * math.cos(phi_b) * math.sin(delta_lambda / 2) ** 2
    )
    return 2 * EARTH_RADIUS_M * math.asin(min(1.0, math.sqrt(max(0.0, inner))))


def clamp_radius(radius_m: float) -> float:
    """Keep a requested radius inside sane bounds."""

    try:
        value = float(radius_m)
    except (TypeError, ValueError):
        return float(MIN_RADIUS_M)
    if math.isnan(value) or value <= 0:
        return float(MIN_RADIUS_M)
    return max(float(MIN_RADIUS_M), min(float(MAX_RADIUS_M), value))


def bounding_box(
    latitude: float,
    longitude: float,
    radius_m: float,
) -> tuple[float, float, float, float]:
    """Return ``(min_lat, max_lat, min_lon, max_lon)`` around a point.

    The box is only a cheap pre-filter for the indexed ``latitude``/
    ``longitude`` columns; the exact haversine distance is applied afterwards.
    """

    lat = float(latitude)
    lon = float(longitude)
    radius = clamp_radius(radius_m)

    delta_lat = radius / METERS_PER_DEGREE_LAT
    # Guard against division by zero near the poles.
    cos_lat = max(abs(math.cos(math.radians(lat))), 1e-6)
    delta_lon = radius / (METERS_PER_DEGREE_LAT * cos_lat)

    min_lat = max(-90.0, lat - delta_lat)
    max_lat = min(90.0, lat + delta_lat)
    if delta_lon >= 180.0:
        return min_lat, max_lat, -180.0, 180.0
    min_lon = max(-180.0, lon - delta_lon)
    max_lon = min(180.0, lon + delta_lon)
    return min_lat, max_lat, min_lon, max_lon


def format_distance(meters: float | None, lang: str = "ar") -> str:
    """Render a distance in metres the way users expect to read it."""

    if meters is None:
        return "—"
    try:
        value = float(meters)
    except (TypeError, ValueError):
        return "—"
    if math.isnan(value) or math.isinf(value) or value < 0:
        return "—"
    if value < 1000:
        return t(lang, "catalog_distance_m", value=str(int(round(value))))
    kilometres = value / 1000
    if kilometres < 10:
        text = f"{kilometres:.1f}"
    elif kilometres < 100:
        text = f"{kilometres:.0f}"
    else:
        text = f"{int(round(kilometres))}"
    return t(lang, "catalog_distance_km", value=text)
