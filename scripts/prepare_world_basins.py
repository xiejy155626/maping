"""Build a display-only overview from six verified Global Watersheds catchments.

The overview is not a global watershed classification. It contains only named
cases whose original API responses and outlet locations are already cached in
this project. Analysis and export continue to use the unsimplified source data.
"""

from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path

from pyproj import Transformer
from shapely import make_valid
from shapely.geometry import GeometryCollection, MultiPolygon, Polygon, mapping, shape
from shapely.ops import transform, unary_union


ROOT = Path(__file__).resolve().parents[1]
ANALYSIS = ROOT / "public" / "data" / "analysis"
OUTPUT = ROOT / "public" / "data" / "basins"
OUTPUT.mkdir(parents=True, exist_ok=True)

# One larger upstream case is retained for each named basin. Smaller outlet
# catchments remain available for A/B analysis but are not duplicated here.
CASES = [
    ("han-wuhan", "汉江流域", "#4b9faa"),
    ("rhine-bonn", "莱茵河流域", "#6aa78e"),
    ("mississippi", "密西西比河流域", "#5e91b8"),
    ("amazon", "亚马孙河流域", "#3d8d9b"),
    ("nile", "尼罗河流域", "#7ca0b2"),
    ("murray", "墨累河流域", "#89a76f"),
]

SIMPLIFY_METRES = 12_000
FWD = Transformer.from_crs(4326, 6933, always_xy=True).transform
INV = Transformer.from_crs(6933, 4326, always_xy=True).transform


def polygon_only(value):
    """Return a polygonal geometry while discarding unrelated collection parts."""
    value = make_valid(value)
    if isinstance(value, (Polygon, MultiPolygon)):
        return value
    if isinstance(value, GeometryCollection):
        polygons = [
            part
            for part in value.geoms
            if isinstance(part, (Polygon, MultiPolygon)) and not part.is_empty
        ]
        return unary_union(polygons) if polygons else None
    return None


def source_digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main() -> None:
    presets = {
        item["id"]: item
        for item in json.loads(
            (ROOT / "public" / "data" / "manifest.json").read_text(encoding="utf-8")
        )
    }
    features = []
    records = []

    for source_id, name, color in CASES:
        path = ANALYSIS / f"{source_id}.json"
        payload = json.loads(path.read_text(encoding="utf-8"))
        preset = presets[source_id]

        geometries = [
            geometry
            for feature in payload["watershed"]["features"]
            if (geometry := polygon_only(shape(feature["geometry"]))) is not None
        ]
        if not geometries:
            raise ValueError(f"{source_id}: no polygon geometry")
        original = unary_union(geometries)

        projected = transform(FWD, original)
        displayed = projected.simplify(SIMPLIFY_METRES, preserve_topology=True)
        displayed = polygon_only(displayed)
        if displayed is None or displayed.is_empty:
            raise ValueError(f"{source_id}: simplification removed all geometry")

        label_projected = displayed.representative_point()
        label_lng, label_lat = INV(label_projected.x, label_projected.y)
        geometry = mapping(transform(INV, displayed))
        display_wgs = shape(geometry)

        features.append(
            {
                "type": "Feature",
                "geometry": geometry,
                "bbox": [round(v, 6) for v in display_wgs.bounds],
                "properties": {
                    "id": source_id,
                    "name": name,
                    "color": color,
                    "source_id": source_id,
                    "source": preset["source"],
                    "source_file": f"data/analysis/{source_id}.json",
                    "source_sha256": source_digest(path),
                    "fetched_at": preset["fetched_at"],
                    "outlet": preset["outlet"],
                    "area_km2": preset["area_km2"],
                    "display_simplification_m": SIMPLIFY_METRES,
                    "label_point": [round(label_lng, 6), round(label_lat, 6)],
                    "area_meaning": "upstream catchment",
                },
            }
        )
        records.append(
            {
                "id": source_id,
                "name": name,
                "source_file": f"data/analysis/{source_id}.json",
                "source_sha256": source_digest(path),
                "original_geometry_parts": len(geometries),
                "display_geometry_parts": len(displayed.geoms)
                if isinstance(displayed, MultiPolygon)
                else 1,
                "display_simplification_m": SIMPLIFY_METRES,
                "original_area_km2": round(projected.area / 1e6, 1),
                "display_area_km2": round(displayed.area / 1e6, 1),
                "label_point": [round(label_lng, 6), round(label_lat, 6)],
            }
        )

    collection = {
        "type": "FeatureCollection",
        "features": features,
        "metadata": {
            "title": "已核验世界流域概览",
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "coverage": "Only the six named catchments listed here; not global coverage.",
            "source": "https://mghydro.com/watersheds/help.html",
            "source_data": "Global Watersheds / MERIT-Hydro、MERIT-Basins cached API responses",
            "crs": "WGS 84 (EPSG:4326)",
            "display_method": (
                f"EPSG:4326 source geometry converted to EPSG:6933, "
                f"simplified {SIMPLIFY_METRES} m with topology preserved, "
                "then converted back to EPSG:4326. Display only."
            ),
            "analysis_method": "Original unsimplified geometry is retained for area and A/B set operations.",
        },
    }
    output_path = OUTPUT / "world.geojson"
    output_path.write_text(
        json.dumps(collection, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    (OUTPUT / "metadata.json").write_text(
        json.dumps(
            {
                **collection["metadata"],
                "features": records,
                "output": "data/basins/world.geojson",
                "output_sha256": hashlib.sha256(output_path.read_bytes()).hexdigest(),
                "output_bytes": output_path.stat().st_size,
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )
    print(
        json.dumps(
            {
                "output": str(output_path.relative_to(ROOT)),
                "features": len(features),
                "bytes": output_path.stat().st_size,
            },
            ensure_ascii=False,
        )
    )


if __name__ == "__main__":
    main()
