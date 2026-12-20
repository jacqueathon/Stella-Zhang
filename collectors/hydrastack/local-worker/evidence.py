"""Conservative pilot triage. Never turn a headline into a hiring forecast."""
import re

# Narrow coverage by design. Unknown places go to human review.
LOCAL = (r'(?:Long Beach|Torrance|Irvine|Anaheim|Costa Mesa|El Segundo|'
         r'Hawthorne|Los Angeles(?: County)?|Orange County|Santa Ana)')
SITE = r'(?:campus|plant|factor(?:y|ies)|facility|office|site|warehouse|jobs?)'
LOCAL_SITE = re.compile(
    rf'\b(?:{LOCAL} (?:new )?{SITE}|{SITE} (?:in|at|near) {LOCAL}|'
    rf'(?:hiring|hires|recruiting|recruits|expands|expanding|layoffs) (?:in|at) {LOCAL})\b', re.I)
OUTSIDE = re.compile(r'\b(?:Bastrop County|Texas|Nevada|Arizona|Florida)\b', re.I)
INTENT = re.compile(r'\b(?:spur|boost|encourage|support|stimulate) (?:new )?hiring\b', re.I)
FUNDING = re.compile(r'\b(?:raises?|raised|funding round|financing round)\b', re.I)
HIRING = re.compile(r'\b(?:hir(?:e|ing|es)|recruit(?:s|ing)?|vacancies|openings)\b', re.I)


def screen(title, event, context, critic):
    # Preserve the exact model readings. Only derive routing and reasons.
    flags = []
    headline = title.rsplit(' - ', 1)[0]
    outside = OUTSIDE.search(headline)
    local = LOCAL_SITE.search(headline)
    if outside:
        flags.append('outside place mentioned' if not local else 'mixed locations')
    if not local:
        flags.append('local event site unverified')
    if context['region'] == 'OC/LA' and not LOCAL_SITE.search(context['quote']):
        flags.append('location quote lacks local event site')
    if context['region'] != 'OC/LA':
        flags.append('locality not supported by location model')
    if INTENT.search(headline):
        flags.append('hiring is a stated aim')
    if FUNDING.search(headline):
        flags.append('funding requires separate verification')
    if event['event'] != 'hiring' or not HIRING.search(event['quote']):
        flags.append('no supported hiring claim')
    if critic['verdict'] != 'check source':
        flags.append('critic did not endorse local source check')
    timing = context['timing']
    if timing != 'unknown' and (timing not in headline or timing not in context['quote']):
        flags.append('quarter lacks explicit quote')
    return dict(route='hold' if flags else 'verify original source', reasons=flags,
                forecast_eligible=False)
