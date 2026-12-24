# Golf GPS

A free golf GPS and scorecard web app for one course, Halifax West End. It has no build step: `index.html` is the app.

- `python build_course.py` refreshes `course.json` from OpenStreetMap
- `python build_heights.py` refreshes `heights.json`
- `node test.mjs` runs the checks

## Data

- `course.json`: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the [ODbL](https://opendatacommons.org/licenses/odbl/1-0/)
- `heights.json`: © Environment Agency copyright and/or database right. [Open Government Licence v3](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/)
- Weather: [Open-Meteo](https://open-meteo.com/) (CC BY 4.0)
- `scorecard.json`: from the club's 2026 card

"Playing" yards are a rule of thumb, not a measurement. Not connected with the club.
