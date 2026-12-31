# Between Clubs

A free golf GPS and scorecard web app for Halifax West End, Outlane, Willow Valley, Baildon and Bradford Moor. It has no build step: `index.html` is the app.

- `python build_course.py west-end` (or another id from `courses.js`) refreshes a course from OpenStreetMap
- `python build_heights.py west-end` (or another id) refreshes its heights
- `courses.js` lists the courses, their files and their ratings
- `log.js` sends problems to the `logs` table in Supabase, marked `prod` for the live site and `dev` for anywhere else. They are deleted after 30 days. To read them: `select * from logs where env = 'prod' order by at desc`
- `dashboard.html` shows whether the app is working, its problems and how much is stored, only to people listed in `private.admins` in Supabase
- `node test.mjs` runs the checks

## Data

- `course.json` and every `-course.json`: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the [ODbL](https://opendatacommons.org/licenses/odbl/1-0/)
- `heights.json` and every `-heights.json`: © Environment Agency copyright and/or database right. [Open Government Licence v3](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/)
- Weather: [Open-Meteo](https://open-meteo.com/) (CC BY 4.0)
- `west-end.jpg` ([original](https://commons.wikimedia.org/wiki/File:Corner_of_West_End_Golf_Course_-_geograph.org.uk_-_6511043.jpg)), `outlane.jpg` ([original](https://commons.wikimedia.org/wiki/File:View_over_Outlane_Golf_Course_-_geograph.org.uk_-_7836801.jpg)), `willow-valley.jpg` ([original](https://commons.wikimedia.org/wiki/File:Fairway_on_Willow_Valley_Golf_Course_-_geograph.org.uk_-_7196838.jpg)), `baildon.jpg` ([original](https://commons.wikimedia.org/wiki/File:A_Section_of_Baildon_Golf_Course_-_geograph.org.uk_-_3842762.jpg)): © Chris Heaton, cropped, [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/)
- `scorecard.json`: from the club's 2026 card. `outlane-scorecard.json`: from the card on Outlane's website (picture dated 2018). `willow-valley-scorecard.json`: from the club's website. `bradford-moor-scorecard.json`: from GolfPass, its White and Yellow totals and ratings match the club's website. `baildon-scorecard.json`: from GolfingRecord, not checked against the club's card

"Playing" yards are a rule of thumb, not a measurement. Not connected with any of the clubs.
