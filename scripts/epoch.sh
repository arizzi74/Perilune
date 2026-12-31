#!/bin/bash
set -eu
cd research
for n in 399 301 599 501 502 503 504; do
curl -fsSG 'https://ssd.jpl.nasa.gov/api/horizons.api' --data-urlencode "format=text" --data-urlencode "COMMAND='$n'" --data-urlencode "EPHEM_TYPE='VECTORS'" --data-urlencode "CENTER='500@10'" --data-urlencode "START_TIME='$1'" --data-urlencode "STOP_TIME='2026-12-26 00:00'" --data-urlencode "STEP_SIZE='1d'" --data-urlencode "CSV_FORMAT='YES'" --data-urlencode "VEC_TABLE='2'" --data-urlencode "REF_PLANE='FRAME'" --data-urlencode "OUT_UNITS='KM-S'" -o $n.horizons 
grep -q -F '$$SOE' $n.horizons
done
cd ..
node scripts/data.mjs
