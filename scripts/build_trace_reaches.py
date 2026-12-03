"""Build documented multi-reach trace geometries without synthesizing river lines.

The Natural Earth 1:10m catalog stores the Yangtze trunk under four named
reaches. Their endpoint gaps are measured and retained as breaks by the browser.
"""

from datetime import datetime, timezone
import json
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
WATER = ROOT / "public" / "data" / "water"

GROUPS = {
    "river-Q5413": [
        "river-Q5413",
        "river-Q1038418",
        "river-Q7821148",
        "river-Q1538813",
    ]
}

NETWORKS = {
    "river-Q5413": {
        "raw": ROOT / "data" / "raw" / "yangtze-wuhan-upstream_rivers.geojson",
        "meta": ROOT / "data" / "raw" / "yangtze-wuhan-upstream_rivers.meta.json",
        "file": f"data/water/river-Q5413.network.json",
        "cached_name": WATER / "river-Q5413.network.json",
    }
}


def load_detail(item_id: str) -> dict:
    return json.loads((WATER / f"{item_id}.json").read_text(encoding="utf-8"))


def endpoint_points(geometry: dict) -> list[tuple[float, float]]:
    points = []
    for feature in geometry["features"]:
        if feature["geometry"]["type"] == "LineString":
            lines = [feature["geometry"]["coordinates"]]
        elif feature["geometry"]["type"] == "MultiLineString":
            lines = feature["geometry"]["coordinates"]
        else:
            continue
        for line in lines:
            if len(line) >= 2:
                points.extend([tuple(line[0]), tuple(line[-1])])
    return points


def main() -> None:
    index_path = WATER / "index.json"
    index = json.loads(index_path.read_text(encoding="utf-8"))
    items = {item["id"]: item for item in index["items"]}

    for target_id, component_ids in GROUPS.items():
        details = [load_detail(item_id) for item_id in component_ids]
        features = [
            feature
            for detail in details
            for feature in detail["geometry"]["features"]
        ]
        trace_geometry = {"type": "FeatureCollection", "features": features}
        trace_file = WATER / f"{target_id}.trace.json"
        trace_file.write_text(
            json.dumps(trace_geometry, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )

        components = [
            {
                "id": item_id,
                "name": detail["item"]["name"],
                "original_name": detail["item"]["original_name"],
                "source_url": detail["item"]["source_url"],
                "feature_count": len(detail["geometry"]["features"]),
                "endpoint_count": len(endpoint_points(detail["geometry"])),
            }
            for item_id, detail in zip(component_ids, details)
        ]
        metadata = {
            "trace_file": f"data/water/{target_id}.trace.json",
            "trace_components": components,
            "trace_method": "Named reaches ordered by nearest endpoints from a sourced mouth anchor; endpoint gaps retained",
            "trace_built_at": datetime.now(timezone.utc).isoformat(),
            "trace_limit_km": 30,
            "trace_note": "Composite display trace, not complete hydrologic topology; gaps are not connected with synthetic lines.",
        }
        target_item = items[target_id]
        target_item.update(metadata)
        detail = load_detail(target_id)
        detail["item"].update(metadata)

        network = NETWORKS.get(target_id)
        if network:
            response = json.loads(network["raw"].read_text(encoding="utf-8"))
            source_meta = json.loads(network["meta"].read_text(encoding="utf-8"))
            network["cached_name"].write_text(
                json.dumps(response, ensure_ascii=False, separators=(",", ":")),
                encoding="utf-8",
            )
            network_metadata = {
                "network_file": network["file"],
                "network_source": source_meta["source"],
                "network_source_url": source_meta["url"],
                "network_params": source_meta["params"],
                "network_fetched_at": source_meta["fetched_at"],
                "network_feature_count": len(response["features"]),
                "network_note": "Cached upstream river network at the verified Wuhan outlet. Roles show tributary context; flow direction is not inferred from feature order.",
            }
            target_item.update(network_metadata)
            detail["item"].update(network_metadata)

        (WATER / f"{target_id}.json").write_text(
            json.dumps(detail, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )

    index_path.write_text(
        json.dumps(index, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )


if __name__ == "__main__":
    main()
