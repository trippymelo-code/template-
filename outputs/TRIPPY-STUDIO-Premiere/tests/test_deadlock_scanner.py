"""Offline checks for the Deadlock package scanner. No game or VPK required."""
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "08 Deadlock Essentials" / "Tools"))
import library


class Scanner(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        (self.root / "Tools").mkdir()
        self.vpk = self.root / "pak01_dir.vpk"
        for stem in ("citadel_gc_mod_names", "citadel_gc_hero_names", "citadel_heroes"):
            folder = self.root / "resource/localization" / stem
            folder.mkdir(parents=True)
            (folder / (stem + "_english.txt")).write_text("", encoding="utf8")

    def test_shop(self):
        blocks, index = {}, {}
        for n, slot in enumerate(["WeaponMod", "Tech", "Armor", None, "Future", "Tech"]):
            blocks[str(n)] = f'\t\tm_strShopIconLarge = panorama:"file://{{images}}/items/{n}.png"\n'
            if slot:
                blocks[str(n)] += f'm_eItemSlotType = "EItemSlotType_{slot}"'
            if n != 5:
                index[f"panorama/images/items/{n}_png.vtex_c"] = "crc"
        with patch.object(library, "blocks", return_value=blocks):
            rows = library.shop_items(self.vpk, self.root, index)
            self.assertEqual({r["token"] for r in rows}, {"0", "1", "2"})
            with self.assertRaisesRegex(ValueError, "Shopdaten"):
                library.shop_items(self.vpk, self.root, {})

    def test_extra_ability_and_incomplete_catalog(self):
        icon = ' = panorama:"file://{images}/example.png"'
        hero = "\n".join("m_str" + field + icon for field in
                         ["IconHeroCard", "TopBarVertical", "IconImageSmall", "MinimapImage"])
        hero += "".join(f'\nESlot_Signature_{n} = "ability_{n}"' for n in range(1, 6))
        skills = {f"ability_{n}": "m_strAbilityImage" + icon for n in range(1, 6)}
        with patch.object(library, "blocks", side_effect=[skills, {"hero_test": hero}]):
            rows = library.plan(self.vpk, self.root, {"panorama/images/example_png.vtex_c": "crc"})
        self.assertEqual(len(rows), 9)
        with patch.object(library, "ROOT", self.root), patch.object(library, "cli", return_value=""), \
             patch.object(library, "plan", return_value=rows), patch.object(library, "shop_items", return_value=[]):
            self.assertEqual(len(library.scan(self.vpk)), 9)
            rows.pop()
            self.assertEqual(len(library.scan(self.vpk)), 8)
            rows.pop()
            with self.assertRaisesRegex(ValueError, "Spieldaten"):
                library.scan(self.vpk)


if __name__ == "__main__":
    unittest.main()
