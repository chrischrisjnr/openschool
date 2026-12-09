/**
 * Builds the ~23 s highlight reel (site/media/reel.mp4 + reel.jpg) from the
 * recorded demo videos: five 5-second moments joined with cross-fades.
 *
 *   node scripts/demos/reel.cjs
 */
const { execFileSync } = require("node:child_process");
const path = require("node:path");

const MEDIA = path.resolve(__dirname, "../../site/media");
const SEGMENTS = [
  ["assemble-family", 13], // paying in one checkout
  ["quad-live", 9], // live message arrives
  ["fete-donate", 12, "phone"], // Grandma donates on her phone
  ["lineup-board", 20], // auto-arranging next year's classes
  ["progress-staff", 3], // who needs a check-in
];
const LEN = 5;
const FADE = 0.6;

const args = ["-y", "-v", "error"];
let filter = "";
SEGMENTS.forEach(([file, start, phone], i) => {
  args.push("-ss", String(start), "-t", String(LEN), "-i", path.join(MEDIA, `${file}.mp4`));
  const fit = phone ? "scale=-2:760,pad=1280:800:(ow-iw)/2:20:color=0xf6f8fa" : "scale=1280:800";
  filter += `[${i}:v]${fit},fps=25,format=yuv420p,setpts=PTS-STARTPTS,settb=AVTB[v${i}];`;
});
let prev = "v0";
for (let k = 1; k < SEGMENTS.length; k++) {
  const offset = (k * (LEN - FADE)).toFixed(2);
  filter += `[${prev}][v${k}]xfade=transition=fade:duration=${FADE}:offset=${offset}[x${k}];`;
  prev = `x${k}`;
}
const out = path.join(MEDIA, "reel.mp4");
execFileSync("ffmpeg", [...args, "-filter_complex", filter.slice(0, -1), "-map", `[${prev}]`,
  "-c:v", "libx264", "-crf", "27", "-preset", "slow", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", out], { stdio: "inherit" });
execFileSync("ffmpeg", ["-y", "-v", "error", "-ss", "2.5", "-i", out, "-frames:v", "1", "-q:v", "3", path.join(MEDIA, "reel.jpg")], { stdio: "inherit" });
console.log("✔ Built site/media/reel.mp4");
