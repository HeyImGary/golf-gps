// The courses in the app. Ratings are [course rating, slope]: men's, except Red, which is the ladies'.
// To add one: build its map and heights (see README), type in its scorecard, add a photo (say whose in index.html and the README), list its files in sw.js, and allow its id in the database.
export const COURSES = {
  "west-end": { name: "Halifax West End", photo: "west-end.jpg", files: ["course.json", "scorecard.json", "heights.json"],
    ratings: { Blue: [69.6, 124], White: [69.1, 122], Yellow: [68.1, 120], Red: [71.6, 126] } }, // from the club's 2026 card
  outlane: { name: "Outlane", photo: "outlane.jpg", files: ["outlane-course.json", "outlane-scorecard.json", "outlane-heights.json"],
    ratings: { White: [69.2, 124], Yellow: [67.1, 119], Red: [71.3, 130] } }, // from 18Birdies: the club's card has none
};
