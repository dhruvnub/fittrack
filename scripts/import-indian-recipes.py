"""Extract per-100 g recipe values from the Anuvaad INDB workbook."""
import json
import math
from pathlib import Path
import re
import sys
from xml.etree import ElementTree
from zipfile import ZipFile

NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
FIELDS = {
    "calories": "energy_kcal", "carbs": "carb_g", "protein": "protein_g",
    "fat": "fat_g", "fiber": "fibre_g", "calcium": "calcium_mg",
    "phosphorus": "phosphorus_mg", "magnesium": "magnesium_mg",
    "sodium": "sodium_mg", "potassium": "potassium_mg", "iron": "iron_mg",
    "zinc": "zinc_mg", "vitaminE": "vite_mg", "folate": "folate_ug",
    "vitaminC": "vitc_mg",
}
MACROS = {"calories", "carbs", "protein", "fat"}


def workbook_rows(path):
    with ZipFile(path) as workbook:
        strings = [
            "".join(text.text or "" for text in entry.iter(NS + "t"))
            for entry in ElementTree.fromstring(workbook.read("xl/sharedStrings.xml"))
        ]
        with workbook.open("xl/worksheets/sheet1.xml") as sheet:
            for _, row in ElementTree.iterparse(sheet, events=("end",)):
                if row.tag != NS + "row":
                    continue
                values = {}
                for cell in row:
                    value = cell.findtext(NS + "v")
                    if value is not None:
                        column = re.sub(r"\d+$", "", cell.attrib["r"])
                        values[column] = strings[int(value)] if cell.get("t") == "s" else value
                yield values
                row.clear()


def amount(value):
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return round(number, 5) if math.isfinite(number) and number >= 0 else None


def import_recipes(source, target):
    rows = workbook_rows(source)
    columns = {name: column for column, name in next(rows).items()}
    required = {"food_code", "food_name", "primarysource", *FIELDS.values()}
    if not required <= columns.keys():
        raise ValueError("Use the official Anuvaad INDB 2024.11 recipe workbook.")
    recipes = []
    seen = set()
    for row in rows:
        record = {field: row.get(column) for field, column in columns.items()}
        code = record["food_code"]
        name = (record["food_name"] or "").strip()
        if not code or code in seen or not name:
            continue
        if record["primarysource"] not in {"asc_manual", "bfp_manual", "open_source_recipes"}:
            continue
        values = {key: amount(record.get(field)) for key, field in FIELDS.items()}
        if any(values[key] is None for key in MACROS):
            continue
        # Keep reported total folate separate from DFE. The workbook's vitamin A
        # unit does not identify RAE. It also does not provide vitamin B12.
        for key, fields in (("vitaminD", ("vitd2_ug", "vitd3_ug")), ("vitaminK", ("vitk1_ug", "vitk2_ug"))):
            parts = [amount(record.get(field)) for field in fields]
            if all(part is not None for part in parts):
                values[key] = round(sum(parts), 5)
        recipes.append({"id": code, "name": name, "nutrients": {k: v for k, v in values.items() if v is not None}})
        seen.add(code)
    if not recipes:
        raise ValueError("No recipes were imported.")
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(recipes, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Imported {len(recipes)} Indian recipe references for local use.")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit("Usage: python scripts/import-indian-recipes.py SOURCE.xlsx OUTPUT.json")
    import_recipes(Path(sys.argv[1]), Path(sys.argv[2]))
