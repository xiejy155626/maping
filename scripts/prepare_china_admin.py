"""Add user-provided historical China province intersections.

The source archive has no coordinate-system file and no documented download
origin. Its extent is consistent with WGS84 longitude/latitude, but overlays
remain teaching-only and must not be presented as an authoritative boundary.
"""

from datetime import datetime, timezone
import hashlib
import io
import json
from pathlib import Path
import sys
import zipfile

import shapefile
from pyproj import Transformer
from shapely import make_valid, STRtree
from shapely.geometry import mapping, shape
from shapely.ops import transform, unary_union


ROOT = Path(__file__).resolve().parents[1]
ADMIN = ROOT / "public" / "data" / "admin1"
WATER = ROOT / "public" / "data" / "water"
ANALYSIS = ROOT / "public" / "data" / "analysis"
SOURCE = ROOT / "data" / "admin1" / "china" / "source.zip"
OUT = ADMIN / "china"
FWD = Transformer.from_crs(4326, 6933, always_xy=True).transform
INV = Transformer.from_crs(6933, 4326, always_xy=True).transform


def rounded(value):
    if isinstance(value, float):
        return round(value, 5)
    if isinstance(value, (list, tuple)):
        return [rounded(item) for item in value]
    if isinstance(value, dict):
        return {key: rounded(item) for key, item in value.items()}
    return value


def save(path: Path, value: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps(rounded(value), ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )


def union_feature_collection(feature_collection: dict):
    geometries = [
        shape(feature["geometry"])
        for feature in feature_collection.get("features", [])
        if feature.get("geometry")
    ]
    return make_valid(unary_union(geometries)) if geometries else None


def read_provinces():
    archive = zipfile.ZipFile(SOURCE)
    polygon_stem = next(
        name[:-4]
        for name in archive.namelist()
        if name.endswith("bou2_4p.shp")
    )
    shape_name = polygon_stem + ".shp"
    index_name = polygon_stem + ".shx"
    dbf_name = polygon_stem + ".dbf"
    reader = shapefile.Reader(
        shp=io.BytesIO(archive.read(shape_name)),
        shx=io.BytesIO(archive.read(index_name)),
        dbf=io.BytesIO(archive.read(dbf_name)),
        encoding="gb18030",
    )
    grouped = {}
    for record in reader.iterShapeRecords():
        properties = {
            key.lower(): value
            for key, value in record.record.as_dict().items()
        }
        code = int(properties.get("adcode99") or 0)
        name = str(properties.get("name") or "").strip()
        if not code or not name or record.shape.shapeType == 0:
            continue
        geometry = make_valid(shape(record.shape.__geo_interface__))
        if geometry.is_empty:
            continue
        grouped.setdefault(code, {"name": name, "geometries": []})
        grouped[code]["geometries"].append(geometry)
    return grouped


def main() -> None:
    if not SOURCE.exists():
        raise SystemExit(f"Missing source archive: {SOURCE}")
    grouped = read_provinces()
    admin_index_path = ADMIN / "index.json"
    admin = json.loads(admin_index_path.read_text(encoding="utf-8"))
    regions = []
    geometries = []
    display = []

    for code, entry in sorted(grouped.items()):
        geometry = make_valid(unary_union(entry["geometries"]))
        if geometry.is_empty:
            continue
        region_id = f"CHN-{code}"
        point = geometry.representative_point()
        properties = {
            "id": region_id,
            "name": entry["name"],
            "original_name": entry["name"],
            "country": "中国（教学省界）",
            "code": "CHN",
            "level": "省级行政区",
            "type": "省 / 自治区 / 直辖市 / 特别行政区",
            "color": "#e6e2cd",
            "label": [point.x, point.y],
        }
        admin["regions"][region_id] = properties
        regions.append(properties)
        geometries.append(geometry)
        simplified = transform(
            INV,
            transform(FWD, geometry).simplify(1200, preserve_topology=True),
        )
        display.append(
            {
                "type": "Feature",
                "geometry": mapping(simplified),
                "properties": properties,
            }
        )

    tree = STRtree(geometries)

    def intersect(water_id: str, feature_collection: dict, kind: str):
        geometry = union_feature_collection(feature_collection)
        if geometry is None:
            return
        projected = transform(FWD, geometry)
        found = []
        minor = []
        for index in tree.query(geometry, predicate="intersects"):
            cut = make_valid(geometry.intersection(geometries[index]))
            if cut.is_empty:
                continue
            projected_cut = transform(FWD, cut)
            measure = (
                projected_cut.length
                if kind == "river"
                else projected_cut.area
            )
            if measure >= (100 if kind == "river" else 10000):
                found.append(regions[index]["id"])
            else:
                minor.append(regions[index]["id"])

        item = admin["items"].setdefault(
            water_id,
            {
                "regions": [],
                "minor_contacts": [],
                "excluded_china": False,
                "scope": "WGS84 original geometry intersects teaching province polygons",
            },
        )
        item["regions"] = sorted(
            region
            for region in set(item.get("regions", []) + found)
            if not region.startswith("CHN-") or region in found
        )
        item["minor_contacts"] = sorted(
            region
            for region in set(item.get("minor_contacts", []) + minor)
            if not region.startswith("CHN-") or region in minor
        )
        if found or minor:
            item["excluded_china"] = False
            item["china_source_status"] = (
                "User-provided ADCODE93/99 archive; origin and CRS documentation "
                "missing; teaching reference only"
            )
        else:
            item.pop("china_source_status", None)

    for index, path in enumerate(sorted(WATER.glob("*.json"))):
        if path.name in {"index.json", "search.json"} or ".trace." in path.name or ".network." in path.name:
            continue
        detail = json.loads(path.read_text(encoding="utf-8"))
        intersect(detail["item"]["id"], detail["geometry"], detail["item"]["kind"])
        if index and index % 300 == 0:
            print("China water intersections", index, flush=True)

    for path in ANALYSIS.glob("*.json"):
        basin = json.loads(path.read_text(encoding="utf-8"))
        intersect(path.stem, basin["watershed"], "catchment")

    source_hash = hashlib.sha256(SOURCE.read_bytes()).hexdigest()
    metadata = {
        "source": "User-provided historical China province shapefile archive",
        "source_sha256": source_hash,
        "source_note": (
            "The archive contains ADCODE93/ADCODE99 and no projection file or "
            "download provenance. Extent and known-river cross-checks support "
            "longitude/latitude coordinates; this is not an authoritative "
            "standard-map boundary."
        ),
        "processed_at": datetime.now(timezone.utc).isoformat(),
        "regions": len(regions),
        "method": (
            "Group source polygon parts by ADCODE99; GEOS intersection on "
            "original WGS84 geometry; positive dimension checked in EPSG:6933; "
            "river >=100 m and lake/basin >=0.01 km2; display simplified 1200 m."
        ),
        "browser_file": "data/admin1/china/provinces.geojson",
    }
    save(OUT / "provinces.geojson", {"type": "FeatureCollection", "features": display})
    save(OUT / "metadata.json", metadata)
    admin["china_teaching_boundaries"] = metadata
    save(admin_index_path, admin)
    print("China provinces", len(regions), "sha256", source_hash, flush=True)


if __name__ == "__main__":
    if len(sys.argv) > 1:
        SOURCE = Path(sys.argv[1]).resolve()
    main()
