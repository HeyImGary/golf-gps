# Between Clubs

A free golf GPS and scorecard web app for Halifax West End and Outlane. It has no build step: `index.html` is the app.

- `python build_course.py west-end` (or `outlane`) refreshes a course from OpenStreetMap
- `python build_heights.py west-end` (or `outlane`) refreshes its heights
- `courses.js` lists the courses, their files and their ratings
- `node test.mjs` runs the checks

## Data

- `course.json`, `outlane-course.json`: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the [ODbL](https://opendatacommons.org/licenses/odbl/1-0/)
- `heights.json`, `outlane-heights.json`: © Environment Agency copyright and/or database right. [Open Government Licence v3](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/)
- Weather: [Open-Meteo](https://open-meteo.com/) (CC BY 4.0)
- `west-end.jpg` ([original](https://commons.wikimedia.org/wiki/File:Corner_of_West_End_Golf_Course_-_geograph.org.uk_-_6511043.jpg)), `outlane.jpg` ([original](https://commons.wikimedia.org/wiki/File:View_over_Outlane_Golf_Course_-_geograph.org.uk_-_7836801.jpg)): © Chris Heaton, cropped, [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/)
- `scorecard.json`: from the club's 2026 card. `outlane-scorecard.json`: from the card on Outlane's website (picture dated 2018)

"Playing" yards are a rule of thumb, not a measurement. Not connected with either club.
