from __future__ import annotations

import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent))
import update_csr_feed as feed


class FundingEvidenceLevelTests(unittest.TestCase):
    def test_platform_reference_is_stable_for_a_retained_record(self):
        record = {"id": "stable-record-1", "programme": "Community grant", "funder": "Example"}
        reference = feed.platform_reference_id(record)
        refreshed = {**record, "publication_date": "2026-12-20", "source_excerpt": "Updated evidence"}
        self.assertEqual(feed.platform_reference_id(refreshed), reference)
        self.assertEqual(feed.platform_reference_id({**refreshed, "platform_reference_id": reference}), reference)
        self.assertRegex(reference, r"^ACSI-[0-9A-F]{16}$")

    def test_secondary_source_requires_direct_credible_publisher_url(self):
        self.assertTrue(feed._credible_secondary_url(
            "https://www.thehindu.com/news/example.html",
            "https://www.thehindu.com/",
        ))
        self.assertTrue(feed._credible_secondary_url(
            "https://www.indiapartnernetwork.org/event-details/mizuho-grants-challenge-sustainability",
            "https://www.indiapartnernetwork.org/",
        ))
        self.assertFalse(feed._credible_secondary_url(
            "https://news.google.com/rss/articles/abc",
            "https://www.thehindu.com/",
        ))
        self.assertFalse(feed._credible_secondary_url(
            "https://random-blog.example/funding",
            "https://random-blog.example/",
        ))

    def test_similar_search_hits_deduplicate_by_title_publisher_and_date(self):
        first = {"record_type": "Unverified lead", "programme": "NGO grants announced",
                 "source_publication": "The Hindu", "publication_date": "2026-12-20T08:00:00+05:30",
                 "source_url": "https://news.google.com/rss/articles/one"}
        second = {**first, "source_url": "https://news.google.com/rss/articles/two"}
        self.assertEqual(feed.stable_key(first), feed.stable_key(second))

    def test_snapshot_keeps_all_three_levels_and_never_marks_prospects_open(self):
        records = [
            {"record_type": "Primary source verified", "primary_source_verified": True,
             "verification_level": "VERIFIED", "programme": "Official CSR RFP",
             "funder": "State Foundation", "source_url": "https://foundation.example/rfp",
             "primary_source_url": "https://foundation.example/rfp", "source_publication": "State Foundation",
             "country": "India", "geography": "India", "stage": "Open RFP",
             "publication_date": "2026-12-20", "purpose": "Official notice for NGO applicants."},
            {"record_type": "Unverified lead", "primary_source_verified": False,
             "verification_level": "SOURCE-BACKED PROSPECTS", "source_grade": "secondary",
             "programme": "Foundation funding announcement", "funder": "Example Foundation",
             "source_url": "https://www.thehindu.com/news/funding.html",
             "source_publication_url": "https://www.thehindu.com/", "source_publication": "The Hindu",
             "source_excerpt": "The foundation announced a funding round for community projects.",
             "country": "India", "geography": "India", "stage": "Open RFP",
             "publication_date": "2026-12-20", "purpose": "A report about a funding round."},
            {"record_type": "Unverified lead", "primary_source_verified": False,
             "verification_level": "RESEARCH LEADS", "source_grade": "unverified_discovery",
             "programme": "Possible NGO partnership call", "funder": "Not disclosed",
             "source_url": "https://news.google.com/rss/articles/research",
             "source_publication": "Not disclosed", "source_excerpt": "Possible call for NGO partners.",
             "country": "Not disclosed", "geography": "Not disclosed", "stage": "Open RFP",
             "publication_date": "2026-12-20", "purpose": "Search result needs source checks."},
        ]
        with patch.object(Path, "read_text", return_value='{"funders": []}'):
            result = feed.build_opportunity_snapshot(
                records, "2026-12-20T10:00:00+00:00", "2026-12-20T15:30:00+05:30",
                193, [], "test-run", "", records,
            )
        self.assertEqual(result["verification_counts"], {
            "VERIFIED": 1, "SOURCE-BACKED PROSPECTS": 1, "RESEARCH LEADS": 1,
        })
        self.assertEqual(result["newly_discovered"], result["verification_counts"])
        self.assertEqual(len(result["opportunities"]), 3)
        self.assertTrue(all(row["platform_reference_id"].startswith("ACSI-") for row in result["opportunities"]))
        with patch.object(Path, "read_text", return_value='{"funders": []}'):
            refreshed = feed.build_opportunity_snapshot(
                records, "2026-12-20T10:00:00+00:00", "2026-12-20T15:30:00+05:30",
                193, [], "test-run", "", records,
            )
        self.assertEqual(
            [row["platform_reference_id"] for row in refreshed["opportunities"]],
            [row["platform_reference_id"] for row in result["opportunities"]],
        )
        self.assertFalse(any(
            row["verification_level"] != "VERIFIED" and row["status_key"] == "potentially_open"
            for row in result["opportunities"]
        ))
        secondary = next(row for row in result["opportunities"]
                         if row["verification_level"] == "SOURCE-BACKED PROSPECTS")
        self.assertEqual(secondary["source_excerpt"], records[1]["source_excerpt"])

    def test_empty_result_still_returns_a_valid_snapshot(self):
        with patch.object(Path, "read_text", side_effect=FileNotFoundError):
            result = feed.build_opportunity_snapshot(
                [], "2026-12-20T10:00:00+00:00", "2026-12-20T15:30:00+05:30",
                193, [], "test-run", "", [],
            )
        self.assertEqual(result["opportunities"], [])
        self.assertEqual(result["verification_counts"], {
            "VERIFIED": 0, "SOURCE-BACKED PROSPECTS": 0, "RESEARCH LEADS": 0,
        })


if __name__ == "__main__":
    unittest.main()
