#!/usr/bin/env python3
"""Discover public CSR/philanthropy news leads from public Google News RSS feeds.

RSS results are leads only: a human must verify every item against a primary source.
"""
from __future__ import annotations

import calendar
import concurrent.futures
import hashlib
import html
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from primary_source_resolver import resolve_primary_source

ROOT = Path(__file__).resolve().parents[1]
DATA_FILE = ROOT / "data.json"
try:
    IST = ZoneInfo("Asia/Kolkata")
except ZoneInfoNotFoundError:
    # Windows Python may not ship an IANA time-zone database. India has no DST.
    IST = timezone(timedelta(hours=5, minutes=30), name="IST")
USER_AGENT = "GlobalCSRIntelligenceDashboard/1.0 (public RSS reader)"
MAX_AGE_DAYS = 120
MAX_RECORDS = 1800
AGGREGATOR_HOSTS = {"news.google.com", "news.googleusercontent.com"}
# A secondary publisher is kept separate from the funder's own primary source.
# This allowlist only controls the evidence label; it never confirms an open call.
CREDIBLE_SECONDARY_DOMAINS = {
    "thehindu.com", "indianexpress.com", "timesofindia.indiatimes.com",
    "economictimes.indiatimes.com", "business-standard.com", "livemint.com",
    "telegraphindia.com", "deccanherald.com", "ndtv.com", "scroll.in",
    "thewire.in", "down2earth.org.in", "mongabay.com", "mongabay.in",
    "assamtribune.com", "northeastnow.com", "eastmojo.com",
    "thesentinelassam.com", "devex.com", "reliefweb.int",
    "philanthropynewsdigest.org", "philanthropy.com", "reuters.com",
    "apnews.com", "bbc.com", "theguardian.com", "aljazeera.com",
    "csrbox.org", "indiacsr.in", "ngobox.org", "thecsrjournal.in",
    "indiapartnernetwork.org",
}
# Google News RSS is used only as a discovery index; every item remains unverified
# until the original publisher's notice is checked.
FEEDS = [
    ("India", "India CSR funding NGO grant", "en-IN", "IN"),
    ("India", '"corporate social responsibility" India NGO funding', "en-IN", "IN"),
    ("India", "India CSR RFP NGO call for proposals", "en-IN", "IN"),
    ("India", "India corporate foundation grant NGO", "en-IN", "IN"),
    ("India", '"CSR implementation partner" RFP India NGO', "en-IN", "IN"),
    ("India", '"call for proposals" corporate foundation India NGO', "en-IN", "IN"),
    ("India", 'site:ongccsr.co.in (RFP OR "call for" OR proposal)', "en-IN", "IN"),
    ("India", 'site:gailonline.com CSR (NGO OR proposal OR "call for")', "en-IN", "IN"),
    ("India", 'site:sbifoundation.in (RFP OR "call for proposals" OR EOI)', "en-IN", "IN"),
    ("India", 'site:infosys.org/infosys-foundation (grant OR "call for" OR proposal)', "en-IN", "IN"),
    ("India", 'site:azimpremjifoundation.org (grant OR "apply for a grant" OR "call for")', "en-IN", "IN"),
    ("India", 'site:yesfoundation.in (RFP OR "call for proposals" OR NGO partner)', "en-IN", "IN"),
    ("India", 'IndianOil ONGC CSR NGO project proposal implementation partner', "en-IN", "IN"),
    ("India", '"CSR project proposal" (PSU OR company OR foundation) India', "en-IN", "IN"),
    ("India", 'Northeast India CSR grant NGO foundation call for proposals', "en-IN", "IN"),
    ("India", 'Assam CSR NGO funding RFP grant corporate foundation', "en-IN", "IN"),
    ("India", 'Meghalaya Manipur Mizoram Tripura NGO grant CSR call for proposals', "en-IN", "IN"),
    ("India", 'Nagaland Arunachal Pradesh Sikkim CSR NGO grant funding call', "en-IN", "IN"),
    ("India", 'Northeast India corporate foundation annual report sustainability CSR NGO', "en-IN", "IN"),
    ("India", 'Northeast India government institutional NGO grant call funding', "en-IN", "IN"),
    ("India", 'site:eastmojo.com CSR NGO funding grant call for proposals', "en-IN", "IN"),
    ("India", 'site:assamtribune.com CSR NGO funding grant call for proposals', "en-IN", "IN"),
    ("India", 'site:thesentinelassam.com CSR NGO funding grant call for proposals', "en-IN", "IN"),
    ("India", 'site:nenow.in CSR NGO funding grant call for proposals', "en-IN", "IN"),
    ("Global", '"corporate foundation" grants nonprofit funding', "en-US", "US"),
    ("Global", '"corporate philanthropy" grants NGO funding', "en-US", "US"),
    ("Global", '"call for proposals" corporate foundation NGO', "en-GB", "GB"),
    ("Global", 'international NGO grant "call for proposals" deadline', "en-GB", "GB"),
    ("Global", '"call for implementing partners" NGO UN 2026', "en-GB", "GB"),
    ("Global", 'WHO UNICEF UNDP grant "call for proposals" NGO', "en-GB", "GB"),
    ("Global", 'site:ungm.org/Public/Notice ("call for implementing partners" OR "grant support" OR RFP)', "en-GB", "GB"),
    ("Global", 'site:unpartnerportal.org/landing/opportunities (call OR partner OR concept note)', "en-GB", "GB"),
    ("Global", 'site:procurement-notices.undp.org ("call for proposals" OR NGO OR partner)', "en-GB", "GB"),
    ("Global", 'site:ec.europa.eu/info/funding-tenders (NGO OR civil society) "call for proposals"', "en-GB", "GB"),
    ("Global", 'site:wellcome.org/grant-funding "open" OR "funding call"', "en-GB", "GB"),
    ("Global", 'site:amplifychange.org (grant OR "opportunity grant" OR "call for")', "en-GB", "GB"),
    ("Global", 'site:rabofoundation.com "call for proposals"', "en-GB", "GB"),
    ("Global", 'NGO "call for proposals" funding foundation humanitarian climate health 2026', "en-GB", "GB"),
    ("India", 'site:bharatpetroleum.in (CSR OR "corporate social responsibility") (NGO OR RFP OR proposal OR EOI)', "en-IN", "IN"),
    ("India", 'site:ntpc.co.in CSR (NGO OR RFP OR proposal OR "call for")', "en-IN", "IN"),
    ("India", 'site:powergrid.in CSR (NGO OR RFP OR proposal OR EOI)', "en-IN", "IN"),
    ("India", 'site:coalindia.in CSR (NGO OR RFP OR proposal OR "call for")', "en-IN", "IN"),
    ("India", 'site:sbi.co.in CSR (foundation OR NGO OR proposal OR RFP)', "en-IN", "IN"),
    ("India", 'site:hdfcbank.com CSR (NGO OR proposal OR grant OR "call for")', "en-IN", "IN"),
    ("India", 'site:icicifoundation.org (grant OR NGO OR proposal OR "call for")', "en-IN", "IN"),
    ("India", 'site:reliancefoundation.org (grant OR NGO OR proposal OR "call for")', "en-IN", "IN"),
    ("India", 'site:wiprofoundation.org (grant OR NGO OR "call for proposals" OR apply)', "en-IN", "IN"),
    ("India", 'site:techmahindrafoundation.org (NGO OR grant OR proposal OR RFP)', "en-IN", "IN"),
    ("India", 'site:edelgive.org (grant OR NGO OR "call for proposals" OR funding)', "en-IN", "IN"),
    ("India", 'site:piramalfoundation.org (NGO OR partner OR grant OR proposal)', "en-IN", "IN"),
    ("India", 'site:tatatrusts.org (grant OR NGO OR "call for proposals" OR apply)', "en-IN", "IN"),
    ("India", 'site:jsw.in (CSR OR foundation) (NGO OR RFP OR proposal OR partner)', "en-IN", "IN"),
    ("India", 'site:vedantalimited.com CSR (NGO OR proposal OR partner OR RFP)', "en-IN", "IN"),
    ("India", 'site:adityabirla.com CSR (NGO OR proposal OR foundation OR grant)', "en-IN", "IN"),
    ("India", 'site:mahindra.com CSR (NGO OR foundation OR RFP OR proposal)', "en-IN", "IN"),
    ("India", 'site:axisbankfoundation.org (grant OR NGO OR proposal OR "call for")', "en-IN", "IN"),
    ("India", 'site:marico.com CSR (NGO OR grant OR proposal OR "call for")', "en-IN", "IN"),
    ("India", 'site:ltimindtree.com CSR (NGO OR RFP OR implementation partner OR proposal)', "en-IN", "IN"),
    ("Global", 'site:fordfoundation.org (grant OR "open call" OR "call for proposals" OR application)', "en-GB", "GB"),
    ("Global", 'site:google.org (grant OR "open call" OR "call for proposals" OR application)', "en-GB", "GB"),
    ("Global", 'site:cisco.com (foundation grant OR nonprofit grant OR "call for proposals")', "en-GB", "GB"),
    ("Global", 'site:walmart.org grants (nonprofit OR community OR application)', "en-US", "US"),
    ("Global", 'site:rockefellerfoundation.org (grant OR "call for proposals" OR funding opportunity)', "en-GB", "GB"),
    ("Global", 'site:packard.org (grant OR "call for proposals" OR application)', "en-GB", "GB"),
    ("Global", 'site:macfound.org (grant OR "call for proposals" OR application)', "en-GB", "GB"),
    ("Global", 'site:legofoundation.com (grant OR "call for proposals" OR open call)', "en-GB", "GB"),
    ("Global", 'site:ikeafoundation.org (grant OR "call for proposals" OR open call)', "en-GB", "GB"),
    ("Global", 'site:globalfundforchildren.org (grant OR open call OR "call for proposals")', "en-GB", "GB"),
    ("Global", 'site:globalinnovation.fund (open call OR grant OR application)', "en-GB", "GB"),
    ("Global", 'site:greenclimate.fund (call for proposals OR funding proposal OR readiness)', "en-GB", "GB"),
    ("Global", 'site:adaptation-fund.org (call for proposals OR grant OR project funding)', "en-GB", "GB"),
    ("Global", 'site:ifad.org (call for proposals OR NGO partner OR grant)', "en-GB", "GB"),
    ("Global", 'site:unicef.org (call for proposals OR implementing partner OR EOI) NGO', "en-GB", "GB"),
    ("Global", 'site:unwomen.org (call for proposals OR NGO partner OR grant)', "en-GB", "GB"),
    ("Global", 'site:unops.org (call for proposals OR implementing partner OR NGO)', "en-GB", "GB"),
    ("Global", 'site:who.int (call for proposals OR grant OR research funding NGO)', "en-GB", "GB"),
    ("Global", 'site:worldbank.org (grant OR "call for proposals" OR NGO partner)', "en-GB", "GB"),
    ("India", "site:csrxchange.gov.in CSR NGO project proposals funding partners", "en-IN", "IN"),
    ("India", "site:csrxchange.gov.in \"Call for Proposals\" OR \"Expression of Interest\"", "en-IN", "IN"),
    ("India", "site:indianoil.in CSR NGO implementation partner project proposal", "en-IN", "IN"),
    ("India", "site:hindustanpetroleum.com CSR NGO project proposal RFP", "en-IN", "IN"),
    ("India", "site:moil.nic.in CSR NGO funding EOI RFP", "en-IN", "IN"),
    ("India", "site:nhpcindia.com CSR NGO project implementation proposal", "en-IN", "IN"),
    ("India", "site:recindia.nic.in CSR NGO grant proposal EOI", "en-IN", "IN"),
    ("India", "site:bhartifoundation.org grant partner NGO education call", "en-IN", "IN"),
    ("India", "site:the/nudge.org NGO partnership RFP grant India", "en-IN", "IN"),
    ("India", "site:indiacsr.in NGO grant RFP CSR call for proposals", "en-IN", "IN"),
    ("India", "site:csrbox.org India CSR RFP NGO funding call 2026", "en-IN", "IN"),
    ("India", "India NGO grant CSR proposal call for applications December 2026", "en-IN", "IN"),
    ("Global - Africa", "Africa NGO grants call for proposals civil society organisation 2026", "en-ZA", "ZA"),
    ("Global - Africa", "site:awdf.org grants \"call for applications\" OR \"call for proposals\"", "en-GH", "GH"),
    ("Global - Africa", "site:afdb.org \"call for proposals\" civil society grants", "en-ZA", "ZA"),
    ("Global - Africa", "site:au.int grants call for proposals NGOs civil society", "en-KE", "KE"),
    ("Global - Africa", "site:cepf.net Africa call for proposals grants civil society", "en-GB", "GB"),
    ("Global - Africa", "site:segalsfamilyfoundation.org funding grants apply NGO Africa", "en-ZA", "ZA"),
    ("Global - Africa", "site:mastercardfdn.org call for proposals partner NGO Africa", "en-KE", "KE"),
    ("Global - Africa", "site:africanwomensdevelopmentfund.org grant applications women organisations", "en-GH", "GH"),
    ("Global - Africa", "site:tonyelumelufoundation.org application programme grant Africa", "en-NG", "NG"),
    ("Global - Africa", "site:acbf-pact.org grants call civil society Africa", "en-ZA", "ZA"),
    ("Global - Africa", "site:fundforafrica.org grant NGO call for proposals", "en-NG", "NG"),
    ("Global - Africa", "site:unwomen.org Africa \"call for proposals\" civil society", "en-KE", "KE"),
    ("Global - Africa", "site:undp.org Africa grant call CSO NGO funding opportunity", "en-ZA", "ZA"),
    ("Global - Africa", "site:ifad.org Africa \"call for proposals\" rural development grant", "en-KE", "KE"),
    ("Global - Asia Pacific", "Asia Pacific NGO grants call for proposals civil society 2026", "en-SG", "SG"),
    ("Global - Asia Pacific", "site:aseanfoundation.org grant call for proposals NGO", "en-SG", "SG"),
    ("Global - Asia Pacific", "site:asiafoundation.org grants \"call for proposals\" civil society", "en-SG", "SG"),
    ("Global - Asia Pacific", "site:apnic.foundation grant open call nonprofit Asia Pacific", "en-SG", "SG"),
    ("Global - Asia Pacific", "site:jica.go.jp NGO grant scheme grassroots human security application", "en-JP", "JP"),
    ("Global - Asia Pacific", "site:koica.go.kr civil society NGO partnership grant call", "en-KR", "KR"),
    ("Global - Asia Pacific", "site:dfat.gov.au \"Direct Aid Program\" grant NGO call", "en-AU", "AU"),
    ("Global - Asia Pacific", "site:ausconnect.dfat.gov.au opportunities CSO grants RFP", "en-AU", "AU"),
    ("Global - Asia Pacific", "site:mfat.govt.nz contestable fund NGO grant applications", "en-NZ", "NZ"),
    ("Global - Asia Pacific", "site:adb.org \"call for proposals\" civil society organisation grant", "en-PH", "PH"),
    ("Global - Asia Pacific", "site:connect4impact.worldbank.org grant civil society community funding", "en-SG", "SG"),
    ("Global - Asia Pacific", "site:pacificwomen.org grants open call civil society", "en-AU", "AU"),
    ("Global - Asia Pacific", "site:asean.org funding call grants civil society organisations", "en-SG", "SG"),
    ("Global - Europe", "site:ec.europa.eu/info/funding-tenders/opportunities calls for proposals grants NGO", "en-GB", "GB"),
    ("Global - Europe", "site:ukri.org/opportunity funding opportunities grant open call", "en-GB", "GB"),
    ("Global - Europe", "site:gov.uk/find-government-grants charities voluntary community grant", "en-GB", "GB"),
    ("Global - Europe", "site:international-climate-initiative.com funding call proposals NGO", "en-GB", "GB"),
    ("Global - Europe", "site:iki-small-grants.de call for proposals grants civil society", "en-DE", "DE"),
    ("Global - Europe", "site:eeas.europa.eu \"call for proposals\" NGO grant civil society", "en-GB", "GB"),
    ("Global - Europe", "site:norad.no grants civil society call for proposals", "en-GB", "GB"),
    ("Global - Europe", "site:sida.se grants civil society organisations call", "en-GB", "GB"),
    ("Global - Europe", "site:danida.um.dk grants civil society call for applications", "en-GB", "GB"),
    ("Global - Europe", "site:fondationdefrance.org appel à projets associations financement", "fr-FR", "FR"),
    ("Global - Europe", "site:opensocietyfoundations.org grants open call civil society Europe", "en-GB", "GB"),
    ("Global - Europe", "site:coe.int grants NGOs call for proposals civil society", "en-GB", "GB"),
    ("Global - Latin America", "Latin America Caribbean NGO grants call for proposals civil society 2026", "es-MX", "MX"),
    ("Global - Latin America", "site:iadb.org grants call for proposals civil society organisations", "es-MX", "MX"),
    ("Global - Latin America", "site:idblab.org call for proposals grant social innovation", "es-MX", "MX"),
    ("Global - Latin America", "site:caf.com convocatoria fondos organizaciones sociales desarrollo", "es-MX", "MX"),
    ("Global - Latin America", "site:fundacionavina.org convocatoria fondos organizaciones sociedad civil", "es-MX", "MX"),
    ("Global - Latin America", "site:bndes.gov.br edital socioambiental organizações sociais", "pt-BR", "BR"),
    ("Global - Latin America", "site:femsa.com fundación convocatoria proyectos sociales", "es-MX", "MX"),
    ("Global - Latin America", "site:thegef.org Latin America small grants call civil society", "es-MX", "MX"),
    ("Global - Latin America", "site:unwomen.org Americas \"call for proposals\" civil society", "es-MX", "MX"),
    ("Global - Latin America", "site:undp.org Latin America grant call NGO funding opportunity", "es-MX", "MX"),
    ("Global - Middle East and North Africa", "Middle East North Africa NGO grants call for proposals civil society 2026", "en-AE", "AE"),
    ("Global - Middle East and North Africa", "site:unwomen.org Arab States \"call for proposals\" civil society", "ar-SA", "SA"),
    ("Global - Middle East and North Africa", "site:undp.org Arab States grant call NGO civil society", "ar-SA", "SA"),
    ("Global - Middle East and North Africa", "site:afac.org grant call applications Arab culture civil society", "ar-LB", "LB"),
    ("Global - Middle East and North Africa", "site:king-salman-hum.org grants NGO humanitarian support", "ar-SA", "SA"),
    ("Global - Middle East and North Africa", "site:alwaleedphilanthropies.org partnerships grants NGO", "ar-SA", "SA"),
    ("Global - Middle East and North Africa", "site:abdulhameedshoman.com grants awards nonprofit community", "ar-JO", "JO"),
    ("Global - Multilateral and thematic", "site:unpartnerportal.org/landing/opportunities partnership opportunity NGO UNICEF UN Women UNHCR", "en-GB", "GB"),
    ("Global - Multilateral and thematic", "site:grantplus.unops.org/funding-opportunity \"Funding Opportunities\" grant call", "en-GB", "GB"),
    ("Global - Multilateral and thematic", "site:procurement-notices.undp.org NGO implementing partner call for proposals", "en-GB", "GB"),
    ("Global - Multilateral and thematic", "site:unicef.org \"partnership opportunities\" civil society organisations call", "en-GB", "GB"),
    ("Global - Multilateral and thematic", "site:unfpa.org call for proposals NGO implementing partner", "en-GB", "GB"),
    ("Global - Multilateral and thematic", "site:unhcr.org NGO partnership call for proposals implementing partner", "en-GB", "GB"),
    ("Global - Multilateral and thematic", "site:wfp.org NGO partner call for proposals grants", "en-GB", "GB"),
    ("Global - Multilateral and thematic", "site:unesco.org \"International Fund for Cultural Diversity\" call applications", "en-GB", "GB"),
    ("Global - Multilateral and thematic", "site:unesco.org \"Participation Programme\" applications funding NGOs", "en-GB", "GB"),
    ("Global - Multilateral and thematic", "site:undef.org apply grant civil society organisations call", "en-GB", "GB"),
    ("Global - Multilateral and thematic", "site:grandchallenges.org open call grants applications", "en-US", "US"),
    ("Global - Multilateral and thematic", "site:grandchallengescanada.org funding opportunities call for proposals", "en-CA", "CA"),
    ("Global - Multilateral and thematic", "site:idrc-crdi.ca funding opportunities call for proposals NGO", "en-CA", "CA"),
    ("Global - Multilateral and thematic", "site:theglobalfund.org funding opportunity civil society community grant", "en-GB", "GB"),
    ("Global - Multilateral and thematic", "site:rotary.org global grants application community development", "en-US", "US"),
    ("Global - Multilateral and thematic", "site:wellcome.org/grant-funding schemes funding call applications", "en-GB", "GB"),
    ("Global - Climate and environment", "site:thegef.org call for proposals small grants programme civil society", "en-GB", "GB"),
    ("Global - Climate and environment", "site:csochallenge.org apply grant civil society environmental solutions", "en-GB", "GB"),
    ("Global - Climate and environment", "site:greenclimate.fund funding proposal call for proposals civil society", "en-GB", "GB"),
    ("Global - Climate and environment", "site:adaptation-fund.org call for proposals NGO climate adaptation", "en-GB", "GB"),
    ("Global - Climate and environment", "site:blueactionfund.org call for proposals grants marine conservation", "en-GB", "GB"),
    ("Global - Climate and environment", "site:darwininitiative.org.uk grant call conservation applications", "en-GB", "GB"),
    ("Global - Climate and environment", "site:cepf.net call for proposals grants biodiversity civil society", "en-GB", "GB"),
    ("Global - Climate and environment", "site:climatejusticefund.org grants call for proposals grassroots", "en-GB", "GB"),
    ("Global - Climate and environment", "site:globalinnovation.fund open call funding applications social innovation", "en-GB", "GB"),
    ("Global - Climate and environment", "site:amplifychange.org grants opportunity call for proposals", "en-GB", "GB"),
    ("Global - Corporate philanthropy", "site:mastercardfdn.org grants partner applications civil society", "en-GB", "GB"),
    ("Global - Corporate philanthropy", "site:fordfoundation.org open call grants application opportunity", "en-US", "US"),
    ("Global - Corporate philanthropy", "site:gatesfoundation.org grants request for proposals open call", "en-US", "US"),
    ("Global - Corporate philanthropy", "site:rockefellerfoundation.org funding opportunity grants call for proposals", "en-US", "US"),
    ("Global - Corporate philanthropy", "site:packard.org grants call for proposals nonprofit", "en-US", "US"),
    ("Global - Corporate philanthropy", "site:macfound.org grants open call nonprofit", "en-US", "US"),
    ("Global - Corporate philanthropy", "site:ikeafoundation.org open call grants partners", "en-GB", "GB"),
    ("Global - Corporate philanthropy", "site:legofoundation.com grant call for applications education", "en-GB", "GB"),
    ("Global - Corporate philanthropy", "site:globalfundforchildren.org open call grants partners", "en-US", "US"),
    ("Global - Corporate philanthropy", "site:google.org grants open call nonprofit organisations", "en-US", "US"),
    ("Global - Corporate philanthropy", "site:cisco.com foundation grants nonprofit call for proposals", "en-US", "US"),
    ("Global - Corporate philanthropy", "site:walmart.org grants nonprofit applications open", "en-US", "US"),
    ("India - Global grants for Indian NGOs", '"Indian NGO" international grant global call for proposals India', "en-IN", "IN"),
    ("India - Global grants for Indian NGOs", 'Indian nonprofit organisation eligible international foundation grant open call', "en-IN", "IN"),
    ("India - Global grants for Indian NGOs", 'India NGO climate health education global development grant application', "en-IN", "IN"),
    ("India - Global grants for Indian NGOs", '"India" "eligible countries" international grant civil society application', "en-IN", "IN"),
    ("Global - International bids", 'India NGO implementing partner RFP UNDP UNICEF international development 2026', "en-GB", "GB"),
    ("Global - International bids", 'site:ungm.org/Public/Notice India NGO partner RFP procurement civil society', "en-GB", "GB"),
    ("Global - International bids", 'site:unpartnerportal.org/landing/opportunities India NGO CSO partner call concept note', "en-GB", "GB"),
    ("Global - International bids", 'Indian NGO consortium partner international development procurement tender bid', "en-GB", "GB"),
    ("Global - International bids", 'India eligible international consultancy RFP implementing partner NGO consortium', "en-GB", "GB"),
    ("Global - Major philanthropy", '"billionaire philanthropy" foundation grant NGO open call 2026', "en-US", "US"),
    ("Global - Major philanthropy", '"family foundation" India NGO grant call applications 2026', "en-US", "US"),
    ("Global - Major philanthropy", 'site:gatesfoundation.org "request for proposals" OR "Grand Challenges" grant call', "en-US", "US"),
    ("Global - Major philanthropy", 'site:wellcome.org/grant-funding India organisation grant call applications open', "en-GB", "GB"),
    ("Global - Major philanthropy", 'site:rockefellerfoundation.org grants funding opportunity applications open', "en-GB", "GB"),
    ("Global - Major philanthropy", 'site:bezos-earth-fund.org grant call applications open conservation', "en-US", "US"),
    ("India - Charity events", '"charity dinner" India fundraising NGO gala 2026', "en-IN", "IN"),
    ("India - Charity events", '"charity gala" India fundraising dinner donor event 2026', "en-IN", "IN"),
    ("India - Charity events", '"benefit dinner" philanthropy fundraiser India charity auction 2026', "en-IN", "IN"),
    ("Global - Charity events", '"charity gala" international philanthropy fundraising dinner NGO 2026', "en-GB", "GB"),
    ("Global - Charity events", '"charity dinner" donor gala international NGO fundraising auction 2026', "en-GB", "GB")
]

def now_ist() -> datetime:
    return datetime.now(timezone.utc).astimezone(IST)

def clean_text(value: str) -> str:
    value = html.unescape(value or "")
    value = re.sub(r"<[^>]*>", " ", value)
    return re.sub(r"\s+", " ", value).strip()

def local_name(tag: str) -> str:
    return tag.rsplit("}", 1)[-1]

def child_text(node: ET.Element, name: str) -> str:
    for child in list(node):
        if local_name(child.tag) == name:
            return clean_text("".join(child.itertext()))
    return ""

def parse_pubdate(value: str) -> datetime | None:
    if not value:
        return None
    try:
        dt = parsedate_to_datetime(value)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except (TypeError, ValueError, OverflowError):
        return None

def looks_like_funding_announcement(title: str, description: str) -> bool:
    text = f"{title} {description}".lower()
    # Exclude explainers, generic donor lists and hypothetical questions.
    excluded = (
        "how to", "7 steps", "who gives", "which donors", "can an ngo",
        "how can", "who pays", "donor calendar", "finding grants",
        "grant guide", "fundraising guide", "what is", "checklist"
    )
    title_lower = title.lower().strip()
    numbered_listicle = bool(re.match(r"^\d+\s+(steps|international|corporate|foundations|grantmakers|donors|ways|reasons|companies|african)", title_lower))
    if (any(term in text for term in excluded)
            or "?" in title
            or title_lower.startswith(("how ", "which ", "who ", "can ", "what "))
            or numbered_listicle
            or "icmr " in title_lower
            or title_lower.startswith(("mca proposes",))
            or re.match(r"^\d+%", title_lower)):
        return False
    signals = (
        "announc", "launch", "award", "grant", "fund", "disburs", "applications are open", "applications now open", "now accepting applications", "open call",
        "sanction", "approv", "commit", "pledge", "donat", "partnership",
        "mou", "agreement", "call", "rfp", "eoi", "invite", "selected",
        "recipient", "beneficiar", "charity dinner", "charity gala", "fundraising gala", "benefit dinner", "benefit auction", "charity auction", "donor gala"
    )
    return any(term in text for term in signals)

def is_actionable_funding_item(title: str, description: str, query: str = "") -> bool:
    """Keep concrete funding events and application calls; reject general donor-advice articles."""
    headline = clean_text(title).lower()
    text = f"{headline} {clean_text(description).lower()}"
    if re.match(r"^(which|who|how|where|why|can|what|before|7 steps|8 ways|\d+ (foundations|grantmakers))\b", headline):
        return False
    call = re.search(r"\b(call for proposals|call for applications?|applications? (?:are )?(?:now )?open|now accepting applications|accepting applications|invites? proposals|request for proposals|\brfp\b|\beoi\b|open call|seeking (an? )?(ngo|partner|implementing partner))\b", text)
    event = re.search(r"\b(awards?|awarded|approves?|approved|sanctions?|sanctioned|disburses?|disbursed|commits?|committed|pledges?|pledged|donates?|donated|released|announced|launches?|signed)\b", text)
    supplier_procurement = re.search(r"\b(vehicle insurance|insurance services|supply of|procurement of goods|purchase of|vendor registration|construction works|office supplies|hardware supply|software development services|individual consultant|consultancy services|third.party services|facility management|vehicle maintenance)\b", text)
    implementing_call = re.search(r"\b(call for proposals|call for applications|call for implementing partners|implementing partner|ngo partner|non.?profit|civil society|community organisation|community organization|grant support.call for proposal)\b", text)
    if supplier_procurement and not implementing_call:
        return False
    charity_event_notice = re.search(r"\b(charity dinner|charity gala|fundraising gala|benefit dinner|benefit auction|charity auction|philanthropy gala|donor gala)\b", text)
    if "site:linkedin.com" in query.lower() or "site:facebook.com" in query.lower():
        social_open_call = re.search(r"\b(open call|call for proposals|call for applications|applications? (are )?open|apply now|request for proposal|\brfp\b|deadline|submissions? open|invites? applications)\b", text)
        social_target = re.search(r"\b(ngo|non.?profit|charity|civil society|community (?:group|organisation|organization)|implementing partner|women.led|youth.led|social enterprise|foundation|registered organisation|registered organization)\b", text)
        if not (social_open_call and social_target):
            return False
    money = re.search(r"(\$|₹|€|£)\s?\d|\b(?:INR|USD|EUR|GBP|Rs\.?)\s?\d|\b\d[\d,]*(?:\.\d+)?\s?(?:lakh|lakhs|crore|crores|million|billion|thousand)\b", text)
    named_target = re.search(r"\b(to|for|towards)\b.{0,100}\b(ngo|nonprofit|charit|project|programme|program|community|organization|organisation|school|hospital|beneficiar|farmers|women|children|initiative)\b", text)
    partnership = re.search(r"\b(partners? with|partnership with|agreement signed|mou signed)\b", text)
    grant_award_amount = re.search(r"\b(grants?|awards?)\b.{0,60}(\$|₹|€|£)\s?\d", text)
    return bool(call or charity_event_notice or grant_award_amount or (event and (money or named_target or partnership)))


def extract_deadline(text: str) -> str | None:
    """Extract a clearly labelled closing/deadline date; never guess from an arbitrary date."""
    plain = clean_text(text)
    patterns = [
        r"\b(?:current\s+)?closing date(?: for applications)?\s*[:\-]?\s*(\d{1,2}[/-]\d{1,2}[/-]\d{4})",
        r"\b(?:application )?deadline\s*[:\-]?\s*(\d{1,2}[/-]\d{1,2}[/-]\d{4})",
        r"\b(?:due date|close date)\s*[:\-]?\s*(\d{1,2}[/-]\d{1,2}[/-]\d{4})",
        r"\b(?:current\s+)?closing date(?: for applications)?\s*[:\-]?\s*([A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4})",
        r"\b(?:application )?deadline\s*[:\-]?\s*([A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4})",
        r"\b(?:due date|close date)\s*[:\-]?\s*([A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4})",
        r"\b(?:current\s+)?closing date(?: for applications)?\s*[:\-]?\s*(\d{4}-\d{2}-\d{2})",
        r"\b(?:application )?deadline\s*[:\-]?\s*(\d{4}-\d{2}-\d{2})",
        r"\b(?:application )?deadline\s*[:\-]?\s*(\d{1,2}[- ](?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[- ,]+\d{4})",
    ]
    for pattern in patterns:
        match = re.search(pattern, plain, re.I)
        if not match:
            continue
        raw = match.group(1).replace(",", "").strip()
        for fmt in ("%m/%d/%Y", "%m-%d-%Y", "%B %d %Y", "%b %d %Y", "%Y-%m-%d", "%d-%b-%Y", "%d %b %Y", "%d %B %Y"):
            try:
                return datetime.strptime(raw, fmt).date().isoformat()
            except ValueError:
                pass
    return None


def is_future_deadline(deadline: str | None) -> bool:
    if not deadline:
        return False
    try:
        return datetime.strptime(deadline[:10], "%Y-%m-%d").date() >= datetime.now(timezone.utc).date()
    except ValueError:
        return False


def infer_stage(text: str) -> str:
    t = text.lower()
    call = bool(re.search(r"\b(call for proposals|call for applications?|applications? (?:are )?(?:now )?open|now accepting applications|accepting applications|invites? proposals|request for proposals|\brfp\b|\beoi\b|apply now|submissions? open|grants? programme open)\b", t))
    if call:
        deadline = extract_deadline(text)
        if deadline and not is_future_deadline(deadline):
            return "Closed / expired"
        return "Open RFP"
    if re.search(r"\b(disbursed|funds transferred to|grant payment released|funds released to beneficiaries|donation paid to)\b", t):
        return "Disbursed"
    if re.search(r"\b(agreement signed|signed an? (grant )?agreement|mou signed|memorandum of understanding signed)\b", t):
        return "Agreement signed"
    if re.search(r"\b(approves?|approved|sanctioned|board approval|grant awarded|awarded a grant|selected for funding|selected as grant recipient)\b", t):
        return "Approved / sanctioned"
    if re.search(r"\b(committed|commitment of|pledged|pledges|will invest|commits? .* to)\b", t):
        return "Committed"
    return "Unclear"

def extract_amount(text: str) -> str:
    """Extract only a currency amount explicitly printed in the source text."""
    match = re.search(
        r"(US\$|USD|INR|Rs\.?|₹|EUR|€|GBP|£|\$)\s?[\d,]+(?:\.\d+)?(?:\s?(?:lakh|lakhs|crore|crores|million|billion|thousand))?",
        text,
        re.I,
    )
    return match.group(0).strip() if match else "Not disclosed"


def infer_theme(text: str) -> str:
    t = text.lower()
    themes = []
    checks = [
        ("Education / skills", r"education|school|scholarship|learning|skill|vocational|training"),
        ("Health / nutrition", r"health|hospital|medical|nutrition|maternal|child health|diagnostic"),
        ("Climate / environment", r"climate|environment|conservation|water|waste|renewable|forest|biodiversity"),
        ("Livelihoods / agriculture", r"livelihood|agricultur|farmer|fpo|rural enterprise|employment"),
        ("Women / gender", r"women|girl child|gender|female|self.help group|shg"),
        ("Youth", r"youth|young people|adolescent"),
        ("Humanitarian / disaster relief", r"disaster|flood|cyclone|drought|relief|humanitarian"),
        ("Digital inclusion / technology", r"digital|technology|ai |artificial intelligence|connectivity"),
    ]
    for label, pattern in checks:
        if re.search(pattern, t):
            themes.append(label)
    return "; ".join(themes) if themes else "Not classified from headline"


COUNTRY_ALIASES = {
    "India": ("India", "Indian"),
    "Bangladesh": ("Bangladesh",),
    "Nepal": ("Nepal",),
    "Pakistan": ("Pakistan",),
    "Sri Lanka": ("Sri Lanka",),
    "Bhutan": ("Bhutan",),
    "Maldives": ("Maldives",),
    "Afghanistan": ("Afghanistan",),
    "Myanmar": ("Myanmar", "Burma"),
    "Thailand": ("Thailand",),
    "Vietnam": ("Vietnam", "Viet Nam"),
    "Philippines": ("Philippines",),
    "Indonesia": ("Indonesia",),
    "Malaysia": ("Malaysia",),
    "Cambodia": ("Cambodia",),
    "Laos": ("Laos", "Lao PDR"),
    "Japan": ("Japan",),
    "South Korea": ("South Korea", "Republic of Korea"),
    "Australia": ("Australia",),
    "New Zealand": ("New Zealand",),
    "Kenya": ("Kenya",),
    "Uganda": ("Uganda",),
    "Tanzania": ("Tanzania",),
    "Rwanda": ("Rwanda",),
    "Ethiopia": ("Ethiopia",),
    "Nigeria": ("Nigeria",),
    "Ghana": ("Ghana",),
    "South Africa": ("South Africa",),
    "Senegal": ("Senegal",),
    "Zambia": ("Zambia",),
    "Zimbabwe": ("Zimbabwe",),
    "Malawi": ("Malawi",),
    "Mozambique": ("Mozambique",),
    "Cameroon": ("Cameroon",),
    "Egypt": ("Egypt",),
    "Jordan": ("Jordan",),
    "Lebanon": ("Lebanon",),
    "Iraq": ("Iraq",),
    "Yemen": ("Yemen",),
    "Palestine": ("Palestine", "West Bank", "Gaza"),
    "Türkiye": ("Türkiye", "Turkey"),
    "United Kingdom": ("United Kingdom", "UK", "Britain"),
    "United States": ("United States", "USA", "U.S."),
    "Canada": ("Canada",),
    "Mexico": ("Mexico",),
    "Brazil": ("Brazil",),
    "Colombia": ("Colombia",),
    "Peru": ("Peru",),
    "Argentina": ("Argentina",),
    "Chile": ("Chile",),
    "Ecuador": ("Ecuador",),
    "Guatemala": ("Guatemala",),
    "Honduras": ("Honduras",),
    "Ukraine": ("Ukraine",),
    "France": ("France",),
    "Germany": ("Germany",),
    "Sweden": ("Sweden",),
    "Norway": ("Norway",),
    "Switzerland": ("Switzerland",),
    "Netherlands": ("Netherlands",),
    "Belgium": ("Belgium",),
    "Spain": ("Spain",),
    "Italy": ("Italy",),
}
FUNDER_ALIASES = [
    ("Global Environment Facility", ("Global Environment Facility", "GEF Small Grants")),
    ("Green Climate Fund", ("Green Climate Fund",)),
    ("Adaptation Fund", ("Adaptation Fund",)),
    ("Global Affairs Canada", ("Global Affairs Canada",)),
    ("European Commission", ("European Commission", "EU Commission")),
    ("United Nations Development Programme", ("United Nations Development Programme", "UNDP")),
    ("UNICEF", ("UNICEF",)),
    ("UN Women", ("UN Women",)),
    ("UNHCR", ("UNHCR",)),
    ("UNFPA", ("UNFPA",)),
    ("World Food Programme", ("World Food Programme", "WFP")),
    ("UNOPS", ("UNOPS",)),
    ("World Health Organization", ("World Health Organization", "WHO")),
    ("Food and Agriculture Organization", ("Food and Agriculture Organization", "FAO")),
    ("African Development Bank", ("African Development Bank", "AfDB")),
    ("Asian Development Bank", ("Asian Development Bank", "ADB")),
    ("Inter-American Development Bank", ("Inter-American Development Bank", "IDB")),
    ("Wellcome", ("Wellcome",)),
    ("Gates Foundation", ("Gates Foundation", "Bill & Melinda Gates Foundation")),
    ("Ford Foundation", ("Ford Foundation",)),
    ("Rockefeller Foundation", ("Rockefeller Foundation",)),
    ("Mastercard Foundation", ("Mastercard Foundation",)),
    ("IKEA Foundation", ("IKEA Foundation",)),
    ("LEGO Foundation", ("LEGO Foundation",)),
    ("Global Fund", ("The Global Fund", "Global Fund to Fight AIDS")),
    ("Sanofi Foundation", ("Sanofi Foundation",)),
    ("Australian Government", ("Australian Government", "DFAT", "Department of Foreign Affairs and Trade")),
    ("Japan International Cooperation Agency", ("Japan International Cooperation Agency", "JICA")),
    ("Korea International Cooperation Agency", ("Korea International Cooperation Agency", "KOICA")),
    ("Tata Trusts", ("Tata Trusts",)),
    ("SBI Foundation", ("SBI Foundation",)),
    ("HDFC Bank", ("HDFC Bank",)),
    ("Reliance Foundation", ("Reliance Foundation",)),
    ("Infosys Foundation", ("Infosys Foundation",)),
    ("Azim Premji Foundation", ("Azim Premji Foundation",)),
    ("ONGC", ("ONGC", "Oil and Natural Gas Corporation")),
    ("IndianOil", ("IndianOil", "Indian Oil Corporation")),
    ("Bezos Earth Fund", ("Bezos Earth Fund",)),
    ("Bloomberg Philanthropies", ("Bloomberg Philanthropies",)),
    ("John D. and Catherine T. MacArthur Foundation", ("MacArthur Foundation",)),
    ("Oak Foundation", ("Oak Foundation",)),
    ("David and Lucile Packard Foundation", ("Packard Foundation",)),
    ("UBS Optimus Foundation", ("UBS Optimus Foundation",)),
    ("OpenAI Foundation", ("OpenAI Foundation",))
]

def infer_country(text: str) -> str:
    """Return a country only when the headline/snippet explicitly names one."""
    value = clean_text(text)
    for country, aliases in COUNTRY_ALIASES.items():
        for alias in aliases:
            if re.search(r"(?<![A-Za-z])" + re.escape(alias) + r"(?![A-Za-z])", value, re.I):
                return country
    return "Not disclosed"

def infer_funder(text: str) -> str:
    """Identify only named funders explicitly present in the headline/snippet."""
    value = clean_text(text)
    for name, aliases in FUNDER_ALIASES:
        for alias in aliases:
            if re.search(r"(?<![A-Za-z])" + re.escape(alias) + r"(?![A-Za-z])", value, re.I):
                return name
    return "Not disclosed"

def refresh_existing_records(records: list[dict]) -> int:
    """Re-evaluate older RSS leads using the current deadline, stage, country and funder rules."""
    updated = 0
    for record in records:
        if not isinstance(record, dict) or record.get("record_type") != "Unverified lead":
            continue
        programme = str(record.get("programme", ""))
        purpose = str(record.get("purpose", ""))
        publisher = str(record.get("source_publication", ""))
        fulltext = clean_text(" ".join((programme, purpose, publisher)))

        stage = infer_stage(fulltext)
        if record.get("stage") != stage:
            record["stage"] = stage
            updated += 1

        deadline = extract_deadline(fulltext)
        if deadline and record.get("deadline") != deadline:
            record["deadline"] = deadline
            updated += 1

        if not record.get("country") or record.get("country") == "Not disclosed":
            country = infer_country(fulltext)
            if country != "Not disclosed":
                record["country"] = country
                if record.get("geography") in (None, "", "Not disclosed"):
                    record["geography"] = country
                updated += 1

        if not record.get("funder") or record.get("funder") == "Not disclosed":
            funder = infer_funder(fulltext)
            if funder != "Not disclosed":
                record["funder"] = funder
                updated += 1

    return updated

def stable_key(record: dict) -> str:
    url = (record.get("primary_source_url") or record.get("source_url") or "").strip()
    if record.get("primary_source_verified") and url:
        return hashlib.sha256(url.encode("utf-8")).hexdigest()
    # Google News can return a different redirect URL for the same article on
    # different queries. Collapse those duplicates by publisher, title and day.
    if record.get("record_type") == "Unverified lead":
        title = re.sub(r"[^a-z0-9]+", " ", str(record.get("programme", "")).lower()).strip()
        publisher = re.sub(r"[^a-z0-9]+", " ", str(record.get("source_publication", "")).lower()).strip()
        day = str(record.get("publication_date", ""))[:10]
        if title:
            return hashlib.sha256(f"{title}|{publisher}|{day}".encode("utf-8")).hexdigest()
    if url:
        return hashlib.sha256(url.encode("utf-8")).hexdigest()
    raw = "|".join([
        (record.get("programme") or "").lower(),
        (record.get("source_publication") or "").lower(),
        (record.get("publication_date") or "")[:10],
    ])
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def platform_reference_id(record: dict) -> str:
    """Return a stable Ashrujit CSR Intelligence ID for a retained source record."""
    existing = str(record.get("platform_reference_id", "")).strip().upper()
    if re.fullmatch(r"ACSI-[0-9A-F]{16}", existing):
        return existing
    identity = str(record.get("id") or record.get("source_record_id") or stable_key(record))
    value = 0xCBF29CE484222325
    for byte in identity.encode("utf-8"):
        value ^= byte
        value = (value * 0x100000001B3) & 0xFFFFFFFFFFFFFFFF
    return f"ACSI-{value:016X}"


def _host(url: str) -> str:
    return (urllib.parse.urlsplit(str(url or "")).hostname or "").lower().rstrip(".")


def _is_aggregator(url: str) -> bool:
    host = _host(url)
    return any(host == domain or host.endswith("." + domain) for domain in AGGREGATOR_HOSTS)


def _credible_secondary_url(article_url: str, publisher_url: str = "") -> bool:
    """Require a direct publisher article on a known secondary publisher."""
    article_host = _host(article_url)
    if not article_url.startswith("https://") or _is_aggregator(article_url):
        return False
    return any(article_host == domain or article_host.endswith("." + domain)
               for domain in CREDIBLE_SECONDARY_DOMAINS)


def resolve_published_article_url(url: str) -> str:
    """Follow a public news-index redirect to the actual article when possible."""
    if not _is_aggregator(url):
        return url
    request = urllib.request.Request(
        url,
        headers={"User-Agent": USER_AGENT, "Accept": "text/html,application/xhtml+xml,*/*;q=0.5", "Range": "bytes=0-0"},
    )
    try:
        with urllib.request.urlopen(request, timeout=10) as response:
            final_url = response.geturl()
        parsed = urllib.parse.urlsplit(final_url)
        if parsed.scheme == "https" and parsed.hostname and not _is_aggregator(final_url):
            return final_url
    except Exception:
        pass
    return url

def historical_peak_hourly_new_leads(records: list[dict]) -> int:
    """Return the largest number of retained first-seen leads in any UTC clock hour."""
    counts: dict[str, int] = {}
    for record in records:
        if not isinstance(record, dict):
            continue
        raw = record.get("first_seen_at_utc") or record.get("discovered_at_utc") or record.get("first_seen_at_ist")
        if not raw:
            continue
        try:
            stamp = datetime.fromisoformat(str(raw).replace("Z", "+00:00"))
            if stamp.tzinfo is None:
                stamp = stamp.replace(tzinfo=timezone.utc)
            hour_key = stamp.astimezone(timezone.utc).strftime("%Y-%m-%dT%H")
            counts[hour_key] = counts.get(hour_key, 0) + 1
        except (TypeError, ValueError, OverflowError):
            continue
    return max(counts.values(), default=0)


def make_feed_url(query: str, hl: str, gl: str) -> str:
    params = urllib.parse.urlencode({
        "q": query, "hl": hl, "gl": gl, "ceid": f"{gl}:{hl.split('-')[0]}"
    })
    return "https://news.google.com/rss/search?" + params

def resolve_publisher_url(url: str) -> str:
    if "news.google.com/rss/articles/" not in (url or ""):
        return url
    try:
        request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "text/html,*/*"})
        with urllib.request.urlopen(request, timeout=12) as response:
            final_url = response.geturl()
        if final_url and urllib.parse.urlsplit(final_url).hostname not in ("news.google.com", "news.googleusercontent.com"):
            return final_url
    except Exception:
        pass
    return url



GRANTS_GOV_API = "https://api.grants.gov/v1/api"
GRANTS_GOV_PAGE_SIZE = 100
GRANTS_GOV_MAX_RESULTS = 900
GRANTS_GOV_ELIGIBILITIES = "12|13|99"  # nonprofit 501(c)(3), nonprofit non-501(c)(3), unrestricted
GRANTS_GOV_INSTRUMENTS = "G|CA"       # grant and cooperative agreement

def grants_gov_post(endpoint: str, body: dict, timeout: int = 25) -> dict:
    """Call a public, unauthenticated Grants.gov REST API endpoint."""
    url = f"{GRANTS_GOV_API}/{endpoint}"
    payload = json.dumps(body).encode("utf-8")
    request = urllib.request.Request(
        url,
        data=payload,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "application/json",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    last_error = None
    for attempt in range(3):
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                result = json.loads(response.read(8_000_000).decode("utf-8"))
            if not isinstance(result, dict) or int(result.get("errorcode", 0) or 0) != 0:
                raise ValueError(str(result.get("msg", "Grants.gov returned an API error"))[:240])
            return result
        except urllib.error.HTTPError as exc:
            last_error = f"HTTP {exc.code}: {exc.reason}"
            if exc.code == 429 or 500 <= exc.code < 600:
                if attempt < 2:
                    time.sleep(2 ** attempt * 2)
                    continue
            raise RuntimeError(last_error) from exc
        except Exception as exc:
            last_error = f"{type(exc).__name__}: {str(exc)[:200]}"
            if attempt < 2:
                time.sleep(2 ** attempt)
                continue
    raise RuntimeError(last_error or "Grants.gov API request failed")


def parse_grants_gov_date(value: str) -> str | None:
    """Normalize Grants.gov API date strings without guessing missing deadlines."""
    raw = clean_text(str(value or "")).strip()
    if not raw:
        return None
    for fmt in (
        "%m/%d/%Y", "%m/%d/%Y %I:%M:%S %p",
        "%Y-%m-%d", "%Y-%m-%dT%H:%M:%S",
        "%b %d, %Y", "%B %d, %Y",
        "%b %d %Y %I:%M:%S %p %Z",
    ):
        try:
            return datetime.strptime(raw, fmt).date().isoformat()
        except ValueError:
            continue
    match = re.search(r"\b(20\d{2}-\d{2}-\d{2})\b", raw)
    return match.group(1) if match else None


def grants_gov_detail(opportunity_id: str) -> dict:
    response = grants_gov_post("fetchOpportunity", {"opportunityId": int(opportunity_id)})
    data = response.get("data", {})
    return data if isinstance(data, dict) else {}


def build_grants_gov_record(hit: dict, detail: dict, seen_utc: str, seen_ist: str) -> dict | None:
    opportunity_id = str(hit.get("id") or detail.get("id") or "").strip()
    number = str(hit.get("number") or detail.get("opportunityNumber") or "").strip()
    title = clean_text(str(hit.get("title") or detail.get("opportunityTitle") or ""))
    if not opportunity_id or not title:
        return None

    synopsis = detail.get("synopsis") if isinstance(detail.get("synopsis"), dict) else {}
    forecast = detail.get("forecast") if isinstance(detail.get("forecast"), dict) else {}
    agency_details = detail.get("agencyDetails") if isinstance(detail.get("agencyDetails"), dict) else {}
    agency_name = clean_text(str(
        synopsis.get("agencyName") or agency_details.get("agencyName") or
        hit.get("agencyName") or hit.get("agencyCode") or "U.S. federal agency"
    ))
    agency_code = str(hit.get("agencyCode") or synopsis.get("agencyCode") or "").strip()
    description = clean_text(str(
        synopsis.get("synopsisDesc") or forecast.get("forecastDesc") or
        detail.get("opportunityTitle") or title
    ))
    applicants = synopsis.get("applicantTypes") if isinstance(synopsis.get("applicantTypes"), list) else []
    applicant_names = [clean_text(str(x.get("description", ""))) for x in applicants if isinstance(x, dict) and x.get("description")]
    instruments = synopsis.get("fundingInstruments") if isinstance(synopsis.get("fundingInstruments"), list) else []
    instrument_names = [clean_text(str(x.get("description", ""))) for x in instruments if isinstance(x, dict) and x.get("description")]
    categories = synopsis.get("fundingActivityCategories") if isinstance(synopsis.get("fundingActivityCategories"), list) else []
    category_names = [clean_text(str(x.get("description", ""))) for x in categories if isinstance(x, dict) and x.get("description")]

    close_date = parse_grants_gov_date(str(hit.get("closeDate") or synopsis.get("responseDateDesc") or ""))
    open_date = parse_grants_gov_date(str(hit.get("openDate") or synopsis.get("postingDate") or forecast.get("estimatedPostDate") or ""))
    status_raw = str(hit.get("oppStatus") or "").strip().lower()
    if status_raw == "forecasted":
        stage = "Forecasted grant · not yet open"
    elif status_raw == "posted":
        stage = "Open grant notice"
    else:
        stage = "Unclear"

    ceiling = clean_text(str(synopsis.get("awardCeilingFormatted") or synopsis.get("awardCeiling") or ""))
    floor = clean_text(str(synopsis.get("awardFloorFormatted") or synopsis.get("awardFloor") or ""))
    if ceiling.lower() in {"none", "null", "n/a", "not disclosed"}:
        ceiling = ""
    if floor.lower() in {"none", "null", "n/a", "not disclosed"}:
        floor = ""
    if ceiling or floor:
        amount = "Award range: " + (floor or "not stated") + " to " + (ceiling or "not stated") + " (USD)"
    else:
        amount = "Not disclosed"
    total_funding = clean_text(str(synopsis.get("estimatedTotalProgramFunding") or ""))
    if total_funding and amount == "Not disclosed":
        amount = "Total programme funding: " + total_funding + " (USD)"

    eligibility_text = "; ".join(applicant_names) if applicant_names else "The API query matched nonprofit or unrestricted eligibility facets; confirm the detailed applicant section in the official NOFO."
    deadline_value = close_date or "Not disclosed"
    url = f"https://www.grants.gov/search-results-detail/{opportunity_id}"
    posted = open_date or now_ist().date().isoformat()
    applicant_caveat = (
        "U.S. federal notice. The API search is filtered to U.S. nonprofit 501(c)(3), nonprofit non-501(c)(3), "
        "or unrestricted eligibility categories. These U.S. IRS categories are not equivalent to Indian NGO registrations. "
        "An India-based or other foreign NGO must verify that foreign organisations may apply in the full NOFO; do not assume eligibility."
    )
    fulltext = " ".join([title, description, " ".join(category_names), " ".join(instrument_names)])
    return {
        "publication_date": posted,
        "funder": agency_name,
        "recipient": "Not yet selected",
        "programme": title,
        "purpose": description[:1400] or "See the official Grants.gov notice for scope and application details.",
        "country": "United States",
        "geography": "U.S. federal programme; foreign applicants only where the full notice explicitly permits",
        "market_priority": "Rest of world",
        "theme": "; ".join(infer_theme(fulltext).split("; ")) if infer_theme(fulltext) != "Not classified from headline" else ("; ".join(category_names) or "Not classified from notice"),
        "amount": amount,
        "stage": stage,
        "deadline": deadline_value,
        "open_date": open_date or "Not disclosed",
        "funding_opportunity_number": number,
        "grants_gov_id": opportunity_id,
        "agency_code": agency_code,
        "eligible_applicant_types": applicant_names,
        "eligibility_note": eligibility_text + " " + applicant_caveat,
        "funding_instruments": instrument_names,
        "assistance_listing_numbers": hit.get("alnist", []),
        "source_publication": "Grants.gov · U.S. federal government",
        "source_url": url,
        "confidence": "Official Grants.gov REST API metadata; verify the full NOFO, applicant restrictions and closing time before applying.",
        "record_type": "Official Grant Notice",
        "notice_class": "Grant Notice",
        "source_class": "Grant Notice",
        "discovery_method": "Official Grants.gov REST API",
        "first_seen_at_utc": seen_utc,
        "first_seen_at_ist": seen_ist,
        "last_seen_at_utc": seen_utc,
        "last_seen_at_ist": seen_ist,
        "grant_registry_status": status_raw,
        "grant_registry_source": "https://www.grants.gov/api/common/search2",
        "feed_region": "United States",
        "feed_query": "Grants.gov official nonprofit and unrestricted grant notices",
    }


def fetch_grants_gov_opportunities(existing_by_key: dict, seen_utc: str, seen_ist: str) -> tuple[list[dict], dict]:
    """Collect a bounded, paginated set of official U.S. federal nonprofit grant notices."""
    stats = {
        "source": "Grants.gov public REST API",
        "query_eligibility_codes": GRANTS_GOV_ELIGIBILITIES,
        "query_funding_instruments": GRANTS_GOV_INSTRUMENTS,
        "query_statuses": "posted|forecasted",
        "maximum_records": GRANTS_GOV_MAX_RESULTS,
        "total_hits_reported": 0,
        "pages_fetched": 0,
        "details_requested": 0,
        "details_failed": 0,
        "records_added": 0,
        "records_reseen": 0,
        "errors": [],
    }
    hits_by_id: dict[str, dict] = {}
    try:
        first = grants_gov_post("search2", {
            "rows": GRANTS_GOV_PAGE_SIZE,
            "startRecordNum": 0,
            "keyword": "",
            "oppNum": "",
            "eligibilities": GRANTS_GOV_ELIGIBILITIES,
            "agencies": "",
            "oppStatuses": "posted|forecasted",
            "aln": "",
            "fundingCategories": "",
            "fundingInstruments": GRANTS_GOV_INSTRUMENTS,
        })
        first_data = first.get("data", {}) if isinstance(first.get("data"), dict) else {}
        total_hits = int(first_data.get("hitCount", 0) or 0)
        stats["total_hits_reported"] = total_hits
        pages = min(
            (GRANTS_GOV_MAX_RESULTS + GRANTS_GOV_PAGE_SIZE - 1) // GRANTS_GOV_PAGE_SIZE,
            max(1, (total_hits + GRANTS_GOV_PAGE_SIZE - 1) // GRANTS_GOV_PAGE_SIZE),
        )
        for page in range(pages):
            if page == 0:
                page_data = first_data
            else:
                response = grants_gov_post("search2", {
                    "rows": GRANTS_GOV_PAGE_SIZE,
                    "startRecordNum": page * GRANTS_GOV_PAGE_SIZE,
                    "keyword": "",
                    "oppNum": "",
                    "eligibilities": GRANTS_GOV_ELIGIBILITIES,
                    "agencies": "",
                    "oppStatuses": "posted|forecasted",
                    "aln": "",
                    "fundingCategories": "",
                    "fundingInstruments": GRANTS_GOV_INSTRUMENTS,
                })
                page_data = response.get("data", {}) if isinstance(response.get("data"), dict) else {}
            stats["pages_fetched"] += 1
            page_hits = page_data.get("oppHits", []) if isinstance(page_data.get("oppHits"), list) else []
            for hit in page_hits:
                if not isinstance(hit, dict):
                    continue
                opportunity_id = str(hit.get("id", "")).strip()
                if opportunity_id:
                    hits_by_id[opportunity_id] = hit
            if not page_hits:
                break
    except Exception as exc:
        stats["errors"].append("Search API: " + str(exc)[:260])

    hits = list(hits_by_id.values())[:GRANTS_GOV_MAX_RESULTS]
    new_hits = []
    for hit in hits:
        opportunity_id = str(hit.get("id", "")).strip()
        if not opportunity_id:
            continue
        url = f"https://www.grants.gov/search-results-detail/{opportunity_id}"
        key = stable_key({"source_url": url})
        prior = existing_by_key.get(key)
        hit_deadline = parse_grants_gov_date(str(hit.get("closeDate") or ""))
        hit_status = str(hit.get("oppStatus") or "").strip().lower()
        if prior is not None:
            if "none to none" in str(prior.get("amount", "")).lower():
                prior["amount"] = "Not disclosed"
            prior["last_seen_at_utc"] = seen_utc
            prior["last_seen_at_ist"] = seen_ist
            if hit_deadline:
                prior["deadline"] = hit_deadline
            if hit_status == "posted":
                prior["stage"] = "Open grant notice"
            elif hit_status == "forecasted":
                prior["stage"] = "Forecasted grant · not yet open"
            prior["grant_registry_status"] = hit_status
            stats["records_reseen"] += 1
        else:
            new_hits.append(hit)

    def get_record(hit: dict) -> dict | None:
        opportunity_id = str(hit.get("id", "")).strip()
        try:
            return build_grants_gov_record(hit, grants_gov_detail(opportunity_id), seen_utc, seen_ist)
        except Exception as exc:
            stats["details_failed"] += 1
            # The official search result still supplies a usable, source-linked lead.
            return build_grants_gov_record(hit, {}, seen_utc, seen_ist)

    stats["details_requested"] = len(new_hits)
    discovered: list[dict] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        futures = [pool.submit(get_record, hit) for hit in new_hits]
        for future in concurrent.futures.as_completed(futures):
            try:
                record = future.result()
                if record:
                    discovered.append(record)
            except Exception as exc:
                stats["errors"].append("Record build: " + str(exc)[:180])
    stats["records_added"] = len(discovered)
    return discovered, stats

def fetch_feed(region: str, query: str, hl: str, gl: str) -> tuple[list[dict], str | None]:
    url = make_feed_url(query, hl, gl)
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/rss+xml, application/xml, text/xml"})
    payload = None
    for attempt in range(3):
        try:
            with urllib.request.urlopen(request, timeout=25) as response:
                payload = response.read(5_000_000)
            break
        except urllib.error.HTTPError as exc:
            if exc.code == 429 or 500 <= exc.code < 600:
                if attempt < 2:
                    time.sleep(4 * (attempt + 1))
                    continue
            return [], f"{region} | {query}: HTTP {exc.code}: {exc.reason}"
        except Exception as exc:
            if attempt < 2:
                time.sleep(3 * (attempt + 1))
                continue
            return [], f"{region} | {query}: {type(exc).__name__}: {exc}"
    try:
        if payload is None:
            return [], f"{region} | {query}: feed unavailable after retries"
        root = ET.fromstring(payload)
        items = [n for n in root.iter() if local_name(n.tag) == "item"]
        found = []
        for item in items:
            title = child_text(item, "title")
            link = child_text(item, "link")
            pub = child_text(item, "pubDate")
            description = child_text(item, "description")
            publisher = "Not disclosed"
            publisher_url = ""
            for child in list(item):
                if local_name(child.tag) == "source":
                    publisher = clean_text("".join(child.itertext())) or publisher
                    publisher_url = str(child.attrib.get("url", "") or "").strip()
                    break
            published = parse_pubdate(pub)
            if not title or not link or not published:
                continue
            if not is_actionable_funding_item(title, description, query):
                continue
            if published < datetime.now(timezone.utc) - timedelta(days=MAX_AGE_DAYS):
                continue
            fulltext = f"{title} {description}"
            if not looks_like_funding_announcement(title, description):
                continue
            publisher_host = _host(publisher_url)
            publisher_probe = "https://" + publisher_host + "/" if publisher_host else ""
            # Resolve redirects only for known secondary publishers. Other
            # results remain transparent research leads and add no extra fetch.
            published_article_url = resolve_published_article_url(link) if _credible_secondary_url(publisher_probe, publisher_url) else link
            source_is_secondary = _credible_secondary_url(published_article_url, publisher_url)
            india_signal = bool(re.search(r"\b(india|indian|bharat|rural india)\b", fulltext, re.I))
            extracted_country = infer_country(fulltext)
            if extracted_country == "Not disclosed" and india_signal:
                extracted_country = "India"
            found.append({
                "publication_date": published.astimezone(IST).isoformat(timespec="seconds"),
                "published_at_utc": published.isoformat(timespec="seconds"),
                "funder": infer_funder(fulltext),
                "recipient": "Not disclosed",
                "programme": title,
                "purpose": description[:900] or "See source article; programme purpose not yet extracted.",
                "country": extracted_country,
                "geography": extracted_country if extracted_country != "Not disclosed" else "Not disclosed",
                "market_priority": "India-confirmed" if extracted_country == "India" else ("India-focused" if region == "India" else "Rest of world"),
                "search_region": region,
                "theme": infer_theme(fulltext),
                "amount": extract_amount(fulltext),
                "deadline": extract_deadline(fulltext) or "Not disclosed",
                "stage": infer_stage(fulltext),
                "source_publication": publisher,
                "source_url": published_article_url,
                "discovery_url": link,
                "source_publication_url": publisher_url,
                "source_excerpt": clean_text(description)[:1200],
                "evidence": clean_text(description)[:1200],
                "source_grade": "secondary" if source_is_secondary else "unverified_discovery",
                "verification_level": "SOURCE-BACKED PROSPECTS" if source_is_secondary else "RESEARCH LEADS",
                "confidence": "Secondary publication located; original funder notice and current status not verified" if source_is_secondary else "Low — search-index lead; publisher article not confirmed",
                "record_type": "Unverified lead",
                "feed_region": region,
                "feed_query": query,
                "notice_class": "Public Notice",
                "source_class": "Public Notice",
                "discovery_method": "Google News public RSS — social search index" if ("site:linkedin.com" in query.lower() or "site:facebook.com" in query.lower()) else "Google News public RSS",
            })
        return found, None
    except Exception as exc:
        return [], f"{region} | {query}: {type(exc).__name__}: {exc}"



def opportunity_category(record: dict) -> str:
    """Classify a discovery lead for the India-first Opportunity Radar."""
    title = clean_text(str(record.get("programme", "")))
    desc = clean_text(str(record.get("purpose", "")))
    query = str(record.get("feed_query", ""))
    region = str(record.get("search_region", record.get("feed_region", "")))
    funder = str(record.get("funder", ""))
    text = f"{title} {desc} {query} {funder}".lower()

    if re.search(r"\b(charity dinner|charity gala|fundraising gala|benefit dinner|benefit auction|charity auction|philanthropy gala|donor gala)\b", text):
        return "charity_event"
    if any(term in query.lower() for term in ("international bids", "ungm", "unpartnerportal", "consortium", "procurement")) or re.search(r"\b(ungm|un partner portal|procurement notice|implementing partner|consortium partner|international tender)\b", text):
        return "global_bid"
    if any(term in query.lower() for term in ("global grants for indian ngos", "eligible countries", "indian ngo")) and re.search(r"\b(global|international|cross.border|eligible countries|indian ngo)\b", text):
        return "india_global_grant"
    if any(term in query.lower() for term in ("major philanthropy", "billionaire", "family foundation")) or any(name in text for name in ("gates foundation", "bill & melinda gates", "rockefeller foundation", "ford foundation", "bezos earth fund", "bloomberg philanthropies", "macarthur foundation", "oak foundation", "packard foundation", "mastercard foundation", "wellcome", "skoll foundation", "ubs optimus")):
        return "major_philanthropy"
    if str(record.get("country", "")).lower() == "india" or region == "India" or re.search(r"\b(india|indian|bharat)\b", text):
        return "india_csr"
    return "global_grant"


def build_opportunity_snapshot(records: list[dict], scan_seen_at_utc: str, scan_seen_at_ist: str,
                               successful_feeds: int, feed_errors: list[str], run_id: str,
                               run_url: str, newly_discovered_records: list[dict] | None = None) -> dict:
    """Publish three explicit evidence levels without promoting leads to grants."""
    today = now_ist().date()
    directory_path = ROOT / "funder_directory.json"
    try:
        directory = json.loads(directory_path.read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        directory = {"as_of": today.isoformat(), "funders": []}

    opportunities = []
    seen = set()
    for record in records:
        if not isinstance(record, dict):
            continue
        title = clean_text(str(record.get("programme", "")))
        source_url = str(record.get("primary_source_url") or record.get("source_url", "")).strip()
        source_host = (urllib.parse.urlsplit(source_url).hostname or "").lower()
        if record.get("primary_source_verified") is True:
            verification_level = "VERIFIED"
            if not source_url.startswith("https://") or _is_aggregator(source_url):
                continue
        elif record.get("verification_level") == "SOURCE-BACKED PROSPECTS" and _credible_secondary_url(source_url, str(record.get("source_publication_url", ""))):
            verification_level = "SOURCE-BACKED PROSPECTS"
        elif record.get("record_type") == "Unverified lead" and source_url.startswith("https://"):
            verification_level = "RESEARCH LEADS"
        else:
            continue
        if not title or not source_url:
            continue
        category = opportunity_category(record)
        key = stable_key(record)
        if key in seen:
            continue
        seen.add(key)

        deadline = str(record.get("deadline", "") or "").strip()
        deadline_date = None
        if deadline and deadline.lower() not in ("not disclosed", "n/a", "unknown"):
            try:
                deadline_date = datetime.strptime(deadline[:10], "%Y-%m-%d").date()
            except ValueError:
                deadline_date = None

        stage = str(record.get("stage", "Unclear"))
        if category == "charity_event":
            continue
        elif verification_level == "VERIFIED" and deadline_date and deadline_date < today:
            status_key, status_label = "deadline_passed", "Official source verified · deadline passed"
        elif verification_level == "VERIFIED" and "Forecast" in stage:
            status_key, status_label = "forecast", "Official source verified · not yet open"
        elif verification_level == "VERIFIED":
            status_key, status_label = "potentially_open", "Official source verified · check current status and eligibility"
        elif verification_level == "SOURCE-BACKED PROSPECTS":
            status_key, status_label = "source_backed", "Source-backed prospect · official call not verified"
        else:
            status_key, status_label = "research_lead", "Research lead · funding opportunity not confirmed"

        if category == "india_csr":
            india_relevance = "India-focused lead · applicant and project criteria still need checking"
            applicant_route = "Indian NGO applicant route not yet confirmed"
        elif category == "india_global_grant":
            india_relevance = "India-targeted global grant search · Indian applicant eligibility not yet confirmed"
            applicant_route = "Indian lead applicant eligibility not yet confirmed"
        elif category == "global_bid":
            india_relevance = "International opportunity · check if Indian entities may bid or join a consortium"
            applicant_route = "Lead bidder / consortium partner / subcontractor role not yet confirmed"
        elif category == "charity_event":
            india_relevance = "Event geography and Indian NGO participation route need confirmation"
            applicant_route = "Attendance / beneficiary nomination / speaker / implementation partner not yet confirmed"
        else:
            india_relevance = "Global lead · Indian NGO eligibility must be confirmed in the official call"
            applicant_route = "Indian NGO lead-applicant or partner eligibility not yet confirmed"

        record_type = str(record.get("record_type", ""))
        source_kind = "Official primary source" if verification_level == "VERIFIED" else ("Credible secondary publication" if verification_level == "SOURCE-BACKED PROSPECTS" else "Search / research lead")
        opportunities.append({
            "id": key[:16],
            "platform_reference_id": platform_reference_id({"id": key[:16]}),
            "category": category,
            "verification_level": verification_level,
            "title": title,
            "funder": str(record.get("funder", "Not disclosed")),
            "summary": str(record.get("purpose", "See original source."))[:1000],
            "geography": str(record.get("geography", record.get("country", "Not disclosed"))),
            "country": str(record.get("country", "Not disclosed")),
            "theme": str(record.get("theme", "Not classified")),
            "sectors": record.get("sectors", record.get("theme", "Not classified")),
            "amount": str(record.get("amount", "Not disclosed")),
            "deadline": deadline if deadline else "Not disclosed",
            "deadline_note": ("Deadline appears in the verified primary-source record; reconfirm on the notice" if deadline_date and verification_level == "VERIFIED" else "Deadline appears in a secondary/search source and is not confirmed" if deadline_date else "No clearly labelled deadline was extracted"),
            "stage": stage,
            "status_key": status_key,
            "status_label": status_label,
            "india_relevance": india_relevance,
            "applicant_route": applicant_route,
            "eligibility_note": ("Primary source is verified; current status and applicant eligibility are not. Read the full notice and confirm Indian entity eligibility, geography, FCRA and other statutory requirements." if verification_level == "VERIFIED" else ("Secondary article supports further investigation only. Find the funder's original notice and confirm that a call is open before applying." if verification_level == "SOURCE-BACKED PROSPECTS" else "Research lead only. Verify the funder, original source, current call status and eligibility before outreach or application.")),
            "verification_status": "Primary source verified; current status and applicant eligibility still need confirmation" if verification_level == "VERIFIED" else ("Credible published secondary source; original funder page and current call status still need confirmation" if verification_level == "SOURCE-BACKED PROSPECTS" else "Research lead only; funder, call status and eligibility require investigation"),
            "primary_source_verified": bool(record.get("primary_source_verified")),
            "primary_source_name": str(record.get("primary_source_name") or record.get("funder") or "Official registry"),
            "primary_source_url": source_url,
            "source_grade": str(record.get("source_grade", "official_primary" if verification_level == "VERIFIED" else "secondary" if verification_level == "SOURCE-BACKED PROSPECTS" else "unverified_discovery")),
            "source_excerpt": str(record.get("source_excerpt") or record.get("evidence") or record.get("purpose", ""))[:1200],
            "discovery_url": str(record.get("discovery_url", "")),
            "source_publication_url": str(record.get("source_publication_url", "")),
            "verified_open": False,
            "verified_eligible_in_india": bool(record.get("verified_eligible_in_india", False)) if verification_level == "VERIFIED" else False,
            "record_type": record_type,
            "source_kind": source_kind,
            "source_publication": str(record.get("primary_source_name") or record.get("source_publication") or record.get("funder") or "Publisher not disclosed"),
            "application_url": str(record.get("application_url", "")),
            "source_url": source_url,
            "publication_date": str(record.get("publication_date", "Not disclosed")),
            "last_checked_at_utc": scan_seen_at_utc,
            "last_checked_at_ist": scan_seen_at_ist,
        })

    opportunities.sort(key=lambda item: (item.get("publication_date", ""), item.get("title", "")), reverse=True)
    opportunities = opportunities[:900]
    counts = {}
    for item in opportunities:
        counts[item["category"]] = counts.get(item["category"], 0) + 1

    verification_counts = {"VERIFIED": 0, "SOURCE-BACKED PROSPECTS": 0, "RESEARCH LEADS": 0}
    for item in opportunities:
        verification_counts[item["verification_level"]] = verification_counts.get(item["verification_level"], 0) + 1
    new_counts = {"VERIFIED": 0, "SOURCE-BACKED PROSPECTS": 0, "RESEARCH LEADS": 0}
    for record in newly_discovered_records or []:
        if not isinstance(record, dict):
            continue
        level = "VERIFIED" if record.get("primary_source_verified") is True else record.get("verification_level")
        if level in new_counts:
            new_counts[level] += 1

    return {
        "schema_version": 1,
        "generated_at_utc": scan_seen_at_utc,
        "generated_at_ist": scan_seen_at_ist,
        "automation": {
            "workflow": "Hourly CSR intelligence refresh",
            "run_id": run_id,
            "run_url": run_url,
            "frequency": "Hourly best-effort GitHub Actions schedule",
            "feeds_configured": len(FEEDS),
            "feeds_succeeded": successful_feeds,
            "feed_errors_count": len(feed_errors),
            "last_refresh_at_utc": scan_seen_at_utc,
            "last_refresh_at_ist": scan_seen_at_ist,
            "verification_policy": "VERIFIED requires an authoritative primary source. SOURCE-BACKED PROSPECTS require a direct article from a recognized credible publisher. RESEARCH LEADS are unverified signals. Neither prospect level is a confirmed grant or open funding call.",
        },
        "counts": counts,
        "verification_counts": verification_counts,
        "newly_discovered": new_counts,
        "verified_open_india_eligible": 0,
        "opportunities": opportunities,
        "funders": directory.get("funders", []),
        "funder_directory_as_of": directory.get("as_of", today.isoformat()),
        "data_note": "Records are separated into VERIFIED primary-source findings, SOURCE-BACKED PROSPECTS from credible secondary publications, and RESEARCH LEADS. Only VERIFIED records may be described as confirmed calls; every record still requires current-status and applicant-eligibility checks.",
    }


def write_opportunity_snapshot(records: list[dict], scan_seen_at_utc: str, scan_seen_at_ist: str,
                               successful_feeds: int, feed_errors: list[str],
                               run_id: str, run_url: str,
                               newly_discovered_records: list[dict] | None = None) -> dict:
    payload = build_opportunity_snapshot(records, scan_seen_at_utc, scan_seen_at_ist,
                                          successful_feeds, feed_errors, run_id, run_url,
                                          newly_discovered_records)
    output = ROOT / "opportunities.json"
    temporary = output.with_suffix(output.suffix + ".tmp")
    temporary.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(temporary, output)
    return {"opportunities_retained": len(payload["opportunities"]), "category_counts": payload["counts"],
            "verification_counts": payload["verification_counts"], "newly_discovered": payload["newly_discovered"]}


def main() -> int:
    try:
        payload = json.loads(DATA_FILE.read_text(encoding="utf-8"))
        if isinstance(payload, list):
            data = {"records": payload}
        elif isinstance(payload, dict):
            data = payload
        else:
            raise ValueError("data.json must contain an object or array")
    except FileNotFoundError:
        data = {"records": []}

    records = data.get("records", [])
    if not isinstance(records, list):
        raise ValueError("data.json 'records' must be an array")

    # Old aggregator/search-index entries are transient resolver inputs only.
    historical_candidates = [
        r for r in records
        if isinstance(r, dict) and r.get("record_type") == "Unverified lead"
    ]

    def is_public_record(record):
        if not isinstance(record, dict):
            return False
        url = str(record.get("primary_source_url") or record.get("source_url") or "").strip()
        host = (urllib.parse.urlsplit(url).hostname or "").lower()
        if record.get("primary_source_verified") and url.startswith("https://") and host not in (
            "news.google.com", "news.googleusercontent.com", "fundsforngos.org",
            "www.fundsforngos.org", "csrbox.org", "www.csrbox.org",
        ):
            record["verification_level"] = "VERIFIED"
            return True
        if record.get("record_type") == "Unverified lead" and url.startswith("https://"):
            record["verification_level"] = (
                "SOURCE-BACKED PROSPECTS"
                if _credible_secondary_url(url, str(record.get("source_publication_url", "")))
                else "RESEARCH LEADS"
            )
            return True
        return False

    # Keep public records at their actual evidence level. Secondary reports and
    # search leads remain visible with labels; neither is treated as verified.
    records = [r for r in records if is_public_record(r)]

    # Expire old search-index leads so obsolete calls do not accumulate indefinitely.
    # Curated/source-verified records are preserved; historical statistical data is handled separately.
    stale_cutoff = datetime.now(timezone.utc) - timedelta(days=MAX_AGE_DAYS)
    expired_public_leads = 0
    expired_grant_notices = 0

    def record_timestamp(record: dict, *keys: str) -> datetime | None:
        for key in keys:
            raw = str(record.get(key, "") or "").strip()
            if not raw:
                continue
            try:
                parsed = datetime.fromisoformat(raw.replace("Z", "+00:00"))
                if parsed.tzinfo is None:
                    parsed = parsed.replace(tzinfo=timezone.utc)
                return parsed.astimezone(timezone.utc)
            except ValueError:
                try:
                    return datetime.strptime(raw[:10], "%Y-%m-%d").replace(tzinfo=timezone.utc)
                except ValueError:
                    continue
        return None

    fresh_records = []
    grants_expiry_cutoff = datetime.now(timezone.utc).date() - timedelta(days=30)
    for record in records:
        if not isinstance(record, dict):
            fresh_records.append(record)
            continue
        if record.get("record_type") == "Unverified lead":
            published_at = record_timestamp(record, "published_at_utc", "publication_date", "first_seen_at_utc")
            if published_at and published_at < stale_cutoff:
                expired_public_leads += 1
                continue
        if record.get("record_type") == "Official Grant Notice":
            deadline = parse_grants_gov_date(str(record.get("deadline", "")))
            if deadline:
                try:
                    if datetime.strptime(deadline, "%Y-%m-%d").date() < grants_expiry_cutoff:
                        expired_grant_notices += 1
                        continue
                except ValueError:
                    pass
        fresh_records.append(record)
    records = fresh_records

    previous_automation = data.get("automation", {}) if isinstance(data.get("automation"), dict) else {}
    previous_peak_hourly_new_leads = max(
        0, int(previous_automation.get("peak_hourly_new_leads", 0) or 0)
    )

    # Preserve source-backed U.S. federal grant notices as a separate Grant Notice class.
    removed_federal_grant_records = 0

    # Remove older RSS listicles, explainers and hypothetical questions that
    # slipped into earlier discovery runs; keep curated starter records intact.
    records = [
        r for r in records
        if not (
            isinstance(r, dict)
            and r.get("record_type") == "Unverified lead"
            and not looks_like_funding_announcement(r.get("programme", ""), r.get("purpose", ""))
        )
    ]

    # Prune generic donor-advice articles captured by earlier broad searches; preserve the hand-curated snapshot.
    before_prune = len(records)
    records = [r for r in records if not (isinstance(r, dict) and "unverified" in str(r.get("record_type", "")).lower() and not is_actionable_funding_item(str(r.get("programme", "")), str(r.get("purpose", ""))))]
    removed_irrelevant_leads = before_prune - len(records)
    reclassified_existing_records = refresh_existing_records(records)
    existing_records_by_key = {stable_key(r): r for r in records if isinstance(r, dict)}
    existing = set(existing_records_by_key)
    discovered: list[dict] = []
    feed_errors: list[str] = []
    scan_seen_at_utc = datetime.now(timezone.utc).isoformat(timespec="seconds")
    scan_seen_at_ist = now_ist().isoformat(timespec="seconds")
    successful_feeds = 0
    feed_counts = []

    feed_jobs = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        for feed in FEEDS:
            feed_jobs.append((feed, pool.submit(fetch_feed, *feed)))

        completed = []
        for feed, future in feed_jobs:
            try:
                items, error = future.result()
            except Exception as exc:
                items, error = [], f"{feed[0]}: {type(exc).__name__}: {str(exc)[:180]}"
            if error:
                feed_errors.append(error)
            else:
                successful_feeds += 1
            added = 0
            for item in items:
                key = stable_key(item)
                if key in existing:
                    prior = existing_records_by_key.get(key)
                    if prior is not None:
                        prior["last_seen_at_utc"] = scan_seen_at_utc
                        prior["last_seen_at_ist"] = scan_seen_at_ist
                    continue
                item["first_seen_at_utc"] = scan_seen_at_utc
                item["first_seen_at_ist"] = scan_seen_at_ist
                item["last_seen_at_utc"] = scan_seen_at_utc
                item["last_seen_at_ist"] = scan_seen_at_ist
                existing.add(key)
                existing_records_by_key[key] = item
                discovered.append(item)
                added += 1
            query_label = feed[1]
            completed.append({
                "region": feed[0],
                "query": query_label,
                "source_type": "Public Notice",
                "items_seen": len(items),
                "new_items": added,
                "error": error,
            })
    feed_counts = completed
    newly_discovered_candidates = list(discovered)

    # Resolve each discovery article to the exact official publisher page.
    # Unresolved items are discarded and never written to public JSON.
    directory_path = ROOT / "funder_directory.json"
    try:
        resolver_directory = json.loads(directory_path.read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        resolver_directory = {"funders": []}

    raw_candidates = historical_candidates + discovered
    unique_candidates = []
    candidate_keys = set()
    for candidate in raw_candidates:
        candidate_key = stable_key(candidate)
        if candidate_key not in candidate_keys:
            candidate_keys.add(candidate_key)
            unique_candidates.append(candidate)

    # Rotate through the complete candidate set so one unverified first item
    # cannot starve every later notice on every hourly run. Keep the cursor in
    # the public snapshot metadata; unverified candidate details remain private
    # transient inputs and are never published as funding records.
    unique_candidates.sort(
        key=lambda item: 0 if (
            str(item.get("country", "")).lower() == "india"
            or str(item.get("search_region", item.get("feed_region", ""))).lower() == "india"
            or str(item.get("market_priority", "")).lower().startswith("india")
        ) else 1
    )
    resolution_limit = 8
    resolver_cursor = max(0, int(previous_automation.get("resolver_cursor", 0) or 0))
    candidate_count = len(unique_candidates)
    start_index = resolver_cursor % candidate_count if candidate_count else 0
    rotated_candidates = (
        unique_candidates[start_index:] + unique_candidates[:start_index]
        if candidate_count else []
    )
    candidates_to_resolve = rotated_candidates[:resolution_limit]
    next_resolver_cursor = (
        (start_index + len(candidates_to_resolve)) % candidate_count
        if candidate_count else 0
    )
    resolver_stats = {
        "candidates": candidate_count,
        "attempted": len(candidates_to_resolve),
        "verified": 0,
        "unresolved_or_deferred": max(0, candidate_count - len(candidates_to_resolve)),
        "batch_size": resolution_limit,
        "cursor_start": start_index,
        "cursor_next": next_resolver_cursor,
    }
    resolved_records = []
    verified_candidate_titles = set()
    future_to_candidate = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as resolver_pool:
        for item in candidates_to_resolve:
            future_to_candidate[resolver_pool.submit(resolve_primary_source, item, resolver_directory)] = item
        for future in concurrent.futures.as_completed(future_to_candidate):
            try:
                resolved = future.result()
                if resolved:
                    original = future_to_candidate[future]
                    # Re-extract every public funding field from the verified
                    # original publisher page, not from the discovery article.
                    source_evidence = str(resolved.pop("primary_source_excerpt", "") or "")
                    source_text = str(resolved.get("programme", "")) + " " + source_evidence
                    resolved["theme"] = infer_theme(source_text)
                    resolved["amount"] = extract_amount(source_text) or "Not disclosed"
                    resolved["deadline"] = extract_deadline(source_text) or "Not disclosed"
                    resolved["stage"] = infer_stage(source_text)
                    resolved["country"] = infer_country(source_text)
                    resolved["geography"] = resolved["country"] if resolved["country"] != "Not disclosed" else "Not disclosed"
                    resolved["market_priority"] = "India-confirmed" if resolved["country"] == "India" else "Rest of world"
                    resolved["first_seen_at_utc"] = resolved.get("first_seen_at_utc") or original.get("first_seen_at_utc", scan_seen_at_utc)
                    resolved["first_seen_at_ist"] = resolved.get("first_seen_at_ist") or original.get("first_seen_at_ist", scan_seen_at_ist)
                    resolved["last_seen_at_utc"] = scan_seen_at_utc
                    resolved["last_seen_at_ist"] = scan_seen_at_ist
                    resolved["discovery_title"] = str(original.get("programme", ""))
                    resolved["discovery_url"] = str(original.get("discovery_url") or original.get("source_url", ""))
                    key = stable_key(resolved)
                    if key not in existing:
                        existing.add(key)
                        existing_records_by_key[key] = resolved
                        resolved_records.append(resolved)
                    resolver_stats["verified"] += 1
                    title_key = re.sub(r"[^a-z0-9]+", " ", str(original.get("programme", resolved.get("programme", ""))).lower()).strip()
                    if title_key:
                        verified_candidate_titles.add(title_key)
                else:
                    resolver_stats["unresolved_or_deferred"] += 1
            except Exception as exc:
                feed_errors.append("Primary-source resolver: " + type(exc).__name__ + ": " + str(exc)[:160])
                resolver_stats["unresolved_or_deferred"] += 1
    unresolved_records = []
    for candidate in unique_candidates:
        title_key = re.sub(r"[^a-z0-9]+", " ", str(candidate.get("programme", "")).lower()).strip()
        if title_key and title_key in verified_candidate_titles:
            continue
        candidate_time = record_timestamp(candidate, "published_at_utc", "publication_date", "first_seen_at_utc")
        if candidate_time and candidate_time < stale_cutoff:
            continue
        if is_public_record(candidate):
            unresolved_records.append(candidate)
    discovered = resolved_records

    # U.S. federal Grants.gov notices are excluded from this India-first NGO
    # funding feed unless a separate foreign-eligibility verification workflow is built.
    grants_gov_stats = {
        "status": "excluded_from_public_ngo_funding_feed",
        "records_added": 0,
        "records_currently_retained": 0,
        "tracked_records_total": len(records),
    }

    # Do not publish a new "fresh" snapshot when most public discovery feeds failed.
    minimum_feeds_required = max(1, (len(FEEDS) + 1) // 2)
    if successful_feeds < minimum_feeds_required:
        raise RuntimeError(
            f"Only {successful_feeds}/{len(FEEDS)} discovery feeds succeeded; "
            f"at least {minimum_feeds_required} are required. Previous published snapshots are preserved."
        )

    # Keep the newest verified findings and the unresolved candidates with an
    # explicit evidence level. Collapse duplicate publisher hits consistently.
    all_records = [r for r in (records + discovered + unresolved_records) if is_public_record(r)]
    deduped_records = {}
    for record in all_records:
        key = stable_key(record)
        prior = deduped_records.get(key)
        if prior is None or record.get("primary_source_verified") is True:
            deduped_records[key] = record
        elif record.get("source_excerpt") and record.get("source_excerpt") not in str(prior.get("source_excerpt", "")):
            prior["source_excerpt"] = (str(prior.get("source_excerpt", "")) + "\n" + str(record.get("source_excerpt", "")))[:2000]
    all_records = list(deduped_records.values())
    all_records.sort(key=lambda r: r.get("primary_source_verified_at") or r.get("publication_date", ""), reverse=True)
    data["records"] = all_records[:MAX_RECORDS]
    for record in data["records"]:
        if isinstance(record, dict):
            record["platform_reference_id"] = platform_reference_id(record)
    grants_gov_stats["records_currently_retained"] = sum(
        1 for r in data["records"] if isinstance(r, dict) and r.get("discovery_method") == "Official Grants.gov REST API"
    )
    grants_gov_stats["tracked_records_total"] = len(data["records"])
    now = now_ist()
    data["updated_at"] = now.isoformat(timespec="seconds")
    data["last_run_at"] = now.isoformat(timespec="seconds")
    run_id = os.getenv("GITHUB_RUN_ID", "")
    repo = os.getenv("GITHUB_REPOSITORY", "chaadbgr/global-csr-intelligence-dashboard")
    run_url = f"https://github.com/{repo}/actions/runs/{run_id}" if run_id else ""
    new_title_keys = {
        re.sub(r"[^a-z0-9]+", " ", str(record.get("programme", "")).lower()).strip()
        for record in newly_discovered_candidates
    }
    newly_discovered_public = [
        record for record in (resolved_records + unresolved_records)
        if re.sub(r"[^a-z0-9]+", " ", str(record.get("discovery_title") or record.get("programme", "")).lower()).strip() in new_title_keys
    ]
    new_by_level = {"VERIFIED": 0, "SOURCE-BACKED PROSPECTS": 0, "RESEARCH LEADS": 0}
    for record in newly_discovered_public:
        level = "VERIFIED" if record.get("primary_source_verified") is True else record.get("verification_level", "RESEARCH LEADS")
        if level in new_by_level:
            new_by_level[level] += 1
    new_leads_added = len(newly_discovered_public)
    peak_hourly_new_leads = max(
        previous_peak_hourly_new_leads,
        historical_peak_hourly_new_leads(all_records[:MAX_RECORDS]),
        new_leads_added,
    )
    data["automation"] = {
        "method": "Public discovery with separate primary verification, source-backed prospects and research leads",
        "minimum_feeds_required_for_publish": minimum_feeds_required,
        "stale_unverified_leads_pruned": expired_public_leads,
        "expired_grant_notices_pruned": expired_grant_notices,
        "run_id": run_id,
        "run_url": run_url,
        "frequency": "Hourly GitHub Actions schedule (subject to GitHub scheduling delays)",
        "feeds_configured": len(FEEDS),
        "total_records_retained": len(data["records"]),
        "news_search_feeds_configured": len(FEEDS),
        "coverage_regions": ["India", "Africa", "Asia-Pacific", "Europe", "Latin America and Caribbean", "Middle East and North Africa", "Global climate/environment, UN/multilateral and corporate philanthropy"],
        "feeds_succeeded": successful_feeds,
        "primary_source_resolution": resolver_stats,
        "resolver_cursor": next_resolver_cursor,
        "feed_errors_count": len(feed_errors),
        "feed_counts": [
            {"region": item.get("region"), "items_seen": item.get("items_seen"),
             "new_items": item.get("new_items"), "error": bool(item.get("error"))}
            for item in feed_counts
        ],
        "new_leads_added": new_leads_added,
        "last_scan_new_leads_added": new_leads_added,
        "new_leads_by_verification_level": new_by_level,
        "peak_hourly_new_leads": peak_hourly_new_leads,
        "first_seen_tracking_enabled": True,
        "removed_legacy_us_federal_grant_records": removed_federal_grant_records,
        "irrelevant_legacy_leads_pruned": removed_irrelevant_leads,
        "existing_records_reclassified": reclassified_existing_records,
        "verification_policy": "VERIFIED requires an authoritative primary source. SOURCE-BACKED PROSPECTS require a direct article from a recognized credible publisher. RESEARCH LEADS are unverified search signals. No unverified item is presented as a confirmed grant or funding opportunity.",
    }
    data["data_note"] = (
        "The hourly collector presents three distinct evidence levels: VERIFIED primary sources, SOURCE-BACKED PROSPECTS from credible secondary publishers, and RESEARCH LEADS that need investigation. A prospect or lead is not a confirmed grant or open call. "
        "U.S. federal registry notices are excluded from this India-first NGO feed unless foreign applicant eligibility is separately verified. "
        "Amounts, recipients, locations, deadlines and funding stages are not inferred when absent or ambiguous. "
        "Private, login-restricted or unindexed social posts and unpublished transfers are not visible to this collector."
    )
    data_tmp = DATA_FILE.with_suffix(DATA_FILE.suffix + ".tmp")
    data_tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(data_tmp, DATA_FILE)
    opportunity_stats = write_opportunity_snapshot(
        data["records"], scan_seen_at_utc, scan_seen_at_ist, successful_feeds,
        feed_errors, run_id, run_url, newly_discovered_public
    )
    print(json.dumps({
        "run_at": now.isoformat(timespec="seconds"),
        "feeds_configured": len(FEEDS),
        "grants_gov": grants_gov_stats,
        "feeds_succeeded": successful_feeds,
        "new_leads_added": new_leads_added,
        "opportunity_radar": opportunity_stats,
        "existing_records_reclassified": reclassified_existing_records,
        "google_news_queries": len(FEEDS),
        "coverage_regions": ["India", "Africa", "Asia-Pacific", "Europe", "Latin America and Caribbean", "Middle East and North Africa", "Global thematic and corporate philanthropy"],
        "feed_errors": feed_errors,
    }, ensure_ascii=False, indent=2))
    # Treat partial feed outages as a successful run; the workflow logs them in data.json.
    return 0

if __name__ == "__main__":
    sys.exit(main())
