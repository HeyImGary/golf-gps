// The courses in the app. Ratings are [course rating, slope]: men's, except Red, which is the ladies'.
// To add one: build its map and heights (see README), type in its scorecard, add a photo if there is a free one (say whose in index.html and the README), list its files in sw.js, and allow its id in the database.
export const COURSES = {
  "west-end": { name: "Halifax West End", photo: "west-end.jpg", files: ["course.json", "scorecard.json", "heights.json"],
    ratings: { Blue: [69.6, 124], White: [69.1, 122], Yellow: [68.1, 120], Red: [71.6, 126] } }, // from the club's 2026 card
  outlane: { name: "Outlane", photo: "outlane.jpg", files: ["outlane-course.json", "outlane-scorecard.json", "outlane-heights.json"],
    ratings: { White: [69.2, 124], Yellow: [67.1, 119], Red: [71.3, 130] } }, // from 18Birdies: the club's card has none
  "willow-valley": { name: "Willow Valley Championship Course", photo: "willow-valley.jpg", files: ["willow-valley-course.json", "willow-valley-scorecard.json", "willow-valley-heights.json"],
    ratings: { Blue: [74.2, 137], White: [72.7, 135], Yellow: [70.9, 131], Red: [71.6, 129] } }, // from the club's website
  baildon: { name: "Baildon", photo: "baildon.jpg", files: ["baildon-course.json", "baildon-scorecard.json", "baildon-heights.json"],
    ratings: { Blue: [73.3, 126], White: [69.7, 111], Yellow: [67, 105], Red: [70.5, 116] } }, // from 18Birdies, not checked against the club's card
  "bradford-moor": { name: "Bradford Moor", files: ["bradford-moor-course.json", "bradford-moor-scorecard.json", "bradford-moor-heights.json"],
    ratings: { White: [68.6, 123], Yellow: [66.2, 121], Red: [69.4, 125] } }, // from the club's website, for its 9 holes played twice
};
