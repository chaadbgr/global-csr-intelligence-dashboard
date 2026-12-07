from __future__ import annotations
import sys
from pathlib import Path
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent))
from primary_source_resolver import PageParser, _domain_matches, _is_aggregator, _similarity

class PrimarySourceResolverTests(unittest.TestCase):
    def test_aggregator_hosts_are_identified(self):
        self.assertTrue(_is_aggregator("https://www.csrbox.org/notice/example"))
        self.assertTrue(_is_aggregator("https://news.google.com/rss/articles/abc"))
        self.assertFalse(_is_aggregator("https://www.yesfoundation.in/rfp/example"))

    def test_official_subdomain_match(self):
        self.assertTrue(_domain_matches("csr.yesfoundation.in", "yesfoundation.in"))
        self.assertFalse(_domain_matches("yesfoundation.in.evil.example", "yesfoundation.in"))

    def test_title_content_similarity(self):
        score, common = _similarity(
            "YES Sashakt Integrated Rural Livelihoods Project",
            "YES Foundation YES Sashakt Integrated Rural Livelihoods Project call"
        )
        self.assertGreaterEqual(common, 3)
        self.assertGreater(score, 0.3)

    def test_parser_extracts_canonical_title_and_links(self):
        parser = PageParser()
        parser.feed('<html><head><title>Official Call</title><link rel="canonical" href="/notice"></head><body><a href="/apply">Apply</a><p>Original notice text</p></body></html>')
        self.assertEqual("Official Call", " ".join(parser.title_parts))
        self.assertEqual("/notice", parser.canonical)
        self.assertIn(("/apply", "Apply"), parser.links)
        self.assertIn("Original notice text", " ".join(parser.text))

if __name__ == "__main__":
    unittest.main()
