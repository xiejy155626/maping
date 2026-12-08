"""Create a global display basemap from real Natural Earth rivers and lakes.

The original 1:10m ZIP archives and their SHA256 records stay in
data/water-catalog. This script only creates simplified display geometry.
Selected water bodies and analytical exports continue to use their original
source geometries.
"""

from __future__ import annotations

import hashlib
import io
import json
import zipfile
from datetime import datetime, timezone
from pathlib import Path

import shapefile
from shapely import make_valid
from shapely.geometry import GeometryCollection, LineString, MultiLineString, MultiPolygon, Polygon, mapping, shape
from shapely.ops import unary_union


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "data" / "water-catalog"
OUTPUT = ROOT / "public" / "data" / "world-water"
OUTPUT.mkdir(parents=True, exist_ok=True)
SIMPLIFY_DEGREES = 0.075

SOURCES = {
    "river": {
        "zip": SOURCE / "ne_10m_rivers_lake_centerlines.zip",
        "meta": SOURCE / "ne_10m_rivers_lake_centerlines.meta.json",
        "output": OUTPUT / "rivers.geojson",
        "id": "ne_10m_rivers_lake_centerlines",
        "feature_types": ("LineString", "MultiLineString"),
    },
    "lake": {
        "zip": SOURCE / "ne_10m_lakes.zip",
        "meta": SOURCE / "ne_10m_lakes.meta.json",
        "output": OUTPUT / "lakes.geojson",
        "id": "ne_10m_lakes",
        "feature_types": ("Polygon", "MultiPolygon"),
    },
}


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def rounded(value):
    if isinstance(value, float):
        return round(value, 5)
    if isinstance(value, (list, tuple)):
        return [rounded(item) for item in value]
    if isinstance(value, dict):
        return {key: rounded(item) for key, item in value.items()}
    return value


def polygonal(geometry):
    geometry = make_valid(geometry)
    if isinstance(geometry, (Polygon, MultiPolygon)):
        return geometry
    if isinstance(geometry, GeometryCollection):
        parts = [
            item
            for item in geometry.geoms
            if isinstance(item, (Polygon, MultiPolygon)) and not item.is_empty
        ]
        return unary_union(parts) if parts else None
    return None


def linear(geometry):
    geometry = make_valid(geometry)
    if isinstance(geometry, (LineString, MultiLineString)):
        return geometry
    if isinstance(geometry, GeometryCollection):
        parts = [
            item
            for item in geometry.geoms
            if isinstance(item, (LineString, MultiLineString)) and not item.is_empty
        ]
        return unary_union(parts) if parts else None
    return None


def read_archive(source: dict) -> tuple[list[dict], dict]:
    archive = source["zip"]
    base = archive.stem
    with zipfile.ZipFile(archive) as zipped:
        reader = shapefile.Reader(
            shp=io.BytesIO(zipped.read(base + ".shp")),
            shx=io.BytesIO(zipped.read(base + ".shx")),
            dbf=io.BytesIO(zipped.read(base + ".dbf")),
        )
        field_names = [field[0] for field in reader.fields[1:]]
        features = []
        original_count = len(reader)
        skipped = 0

        for shape_record, record in zip(reader.shapes(), reader.records()):
            properties = dict(zip(field_names, record))
            feature_class = str(properties.get("featurecla") or "")
            if source["id"] == "ne_10m_rivers_lake_centerlines" and feature_class != "River":
                continue

            geometry = shape(shape_record.__geo_interface__)
            if source["id"] == "ne_10m_lakes":
                geometry = polygonal(geometry)
            else:
                geometry = linear(geometry)
            if geometry is None:
                skipped += 1
                continue

            display = geometry.simplify(SIMPLIFY_DEGREES, preserve_topology=True)
            if display.is_empty:
                skipped += 1
                continue

            display_mapping = rounded(mapping(display))
            features.append(
                {
                    "type": "Feature",
                    "bbox": [round(value, 5) for value in display.bounds],
                    "geometry": display_mapping,
                    "properties": {
                        "name": properties.get("name_zh") or properties.get("name") or "",
                        "name_en": properties.get("name_en") or properties.get("name") or "",
                        "featurecla": feature_class,
                        "scalerank": properties.get("scalerank"),
                        "min_zoom": properties.get("min_zoom"),
                        "min_label": properties.get("min_label"),
                        "ne_id": properties.get("ne_id"),
                        "source_id": source["id"],
                        "geometry_role": "basemap_display",
                    },
                }
            )

    metadata = {
        "source_id": source["id"],
        "source_zip": str(archive.relative_to(ROOT)).replace("\\", "/"),
        "source_sha256": sha256(archive),
        "source_record": json.loads(source["meta"].read_text(encoding="utf-8")),
        "original_feature_count": original_count,
        "display_feature_count": len(features),
        "skipped_feature_count": skipped,
        "display_simplification_degrees": SIMPLIFY_DEGREES,
        "display_only": True,
    }
    return features, metadata


def main() -> None:
    feature_sets = {}
    reports = {}
    for kind, source in SOURCES.items():
        features, report = read_archive(source)
        collection = {
            "type": "FeatureCollection",
            "features": features,
            "metadata": {
                "title": "真实世界河流底图" if kind == "river" else "真实世界湖泊底图",
                "source": "Natural Earth 1:10m physical vectors",
                "generated_at": datetime.now(timezone.utc).isoformat(),
                "coverage": (
                    "All Natural Earth 1:10m River features; lake-centreline and canal features excluded."
                    if kind == "river"
                    else "All Natural Earth 1:10m lake polygon features."
                ),
                "crs": "WGS 84 (EPSG:4326)",
                "display_method": (
                    f"Simplified {SIMPLIFY_DEGREES} decimal degrees with topology preserved. "
                    "Display only; not used for analysis, distance, or area."
                ),
            },
        }
        source["output"].write_text(
            json.dumps(collection, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )
        report["output"] = f"data/world-water/{source['output'].name}"
        report["output_sha256"] = sha256(source["output"])
        report["output_bytes"] = source["output"].stat().st_size
        feature_sets[kind] = collection
        reports[kind] = report

    metadata = {
        "title": "世界真实河湖水系底图",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "source": "Natural Earth 1:10m rivers/lake centerlines and lakes",
        "coverage": (
            "Named and unnamed Natural Earth 1:10m major water features. "
            "This is a small-scale global basemap, not a complete local hydrographic survey."
        ),
        "crs": "WGS 84 (EPSG:4326)",
        "display_simplification_degrees": SIMPLIFY_DEGREES,
        "analysis_note": "Original water-body geometry remains the source for search, analysis, and export.",
        "resources": reports,
    }
    (OUTPUT / "metadata.json").write_text(
        json.dumps(metadata, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print(
        json.dumps(
            {
                "rivers": len(feature_sets["river"]["features"]),
                "lakes": len(feature_sets["lake"]["features"]),
                "bytes": {
                    kind: report["output_bytes"]
                    for kind, report in reports.items()
                },
            },
            ensure_ascii=False,
        )
    )


if __name__ == "__main__":
    main()
