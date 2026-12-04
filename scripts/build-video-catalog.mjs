import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { extname, join, relative, sep } from "node:path";

const projectRoot = process.cwd();
const videoRoot = join(projectRoot, "public", "videos");
const posterRoot = join(projectRoot, "public", "posters", "auto");
const outputPath = join(projectRoot, "data", "video-catalog.json");
const titleOverrides = JSON.parse(
  readFileSync(join(projectRoot, "data", "video-title-overrides.json"), "utf8"),
);
const industryOverrides = JSON.parse(
  readFileSync(join(projectRoot, "data", "video-industry-overrides.json"), "utf8"),
);
const categoryOverrides = JSON.parse(
  readFileSync(join(projectRoot, "data", "video-category-overrides.json"), "utf8"),
);
const statusOverrides = JSON.parse(
  readFileSync(join(projectRoot, "data", "video-status-overrides.json"), "utf8"),
);
const posterTimeOverridesPath = join(projectRoot, "data", "video-poster-time-overrides.json");
const posterTimeOverrides = existsSync(posterTimeOverridesPath)
  ? JSON.parse(readFileSync(posterTimeOverridesPath, "utf8"))
  : {};
const youtubeOverridesPath = join(projectRoot, "data", "video-youtube-overrides.json");
const youtubeOverrides = existsSync(youtubeOverridesPath)
  ? JSON.parse(readFileSync(youtubeOverridesPath, "utf8"))
  : {};
const youtubeOnlyPath = join(projectRoot, "data", "youtube-only-videos.json");
const youtubeOnlyVideos = existsSync(youtubeOnlyPath)
  ? JSON.parse(readFileSync(youtubeOnlyPath, "utf8"))
  : [];

const categories = {
  "01-commercial": { order: 1, slug: "commercial", label: "광고" },
  "02-brand-film": { order: 2, slug: "brand-film", label: "브랜드 필름" },
  "03-product": { order: 1, slug: "commercial", label: "광고" },
  "04-film-content": { order: 4, slug: "film-content", label: "필름 · 콘텐츠" },
  "05-p-lab": { order: 5, slug: "p-lab", label: "P LAB" },
  "06-animation": { order: 6, slug: "animation", label: "애니메이션" },
  "07-awards": { order: 7, slug: "awards", label: "교육생 공모전" },
};
const categoriesBySlug = new Map(
  Object.values(categories).map((category) => [category.slug, category]),
);

function walk(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = join(directory, entry.name);
    return entry.isDirectory() ? walk(fullPath) : [fullPath];
  });
}

function publicUrl(relativePath) {
  return `/${relativePath
    .split(sep)
    .map((part) => encodeURIComponent(part))
    .join("/")}`;
}

function probe(filePath) {
  const result = execFileSync(
    "ffprobe",
    [
      "-v",
      "error",
      "-select_streams",
      "v:0",
      "-show_entries",
      "stream=width,height,sample_aspect_ratio,display_aspect_ratio:format=duration",
      "-of",
      "json",
      filePath,
    ],
    { encoding: "utf8" },
  );
  const parsed = JSON.parse(result);
  const stream = parsed.streams[0];
  const parseRatio = (value) => {
    if (!value || value === "N/A") return null;
    const [left, right] = value.split(":").map(Number);
    return left > 0 && right > 0 ? left / right : null;
  };
  const sampleRatio = parseRatio(stream.sample_aspect_ratio) ?? 1;
  const displayRatio =
    parseRatio(stream.display_aspect_ratio) ??
    (Number(stream.width) * sampleRatio) / Number(stream.height);
  return {
    width: Number(stream.width),
    height: Number(stream.height),
    sampleRatio,
    displayRatio,
    duration: Number(parsed.format.duration),
  };
}

function createPoster(filePath, posterPath, duration, displayRatio, customSeek) {
  if (customSeek === undefined && existsSync(posterPath)) {
    const currentPoster = probe(posterPath);
    const currentRatio = currentPoster.width / currentPoster.height;
    if (Math.abs(currentRatio - displayRatio) < 0.04) return;
  }
  const seek = customSeek !== undefined ? customSeek : Math.min(Math.max(duration * 0.2, 1), Math.max(duration - 0.5, 1));
  execFileSync(
    "ffmpeg",
    [
      "-loglevel",
      "error",
      "-y",
      "-ss",
      seek.toFixed(3),
      "-i",
      filePath,
      "-frames:v",
      "1",
      "-vf",
      "scale='trunc(iw*sar/2)*2':ih,setsar=1,scale='min(1280,iw)':-2",
      "-q:v",
      "4",
      posterPath,
    ],
    { stdio: "inherit" },
  );
}

mkdirSync(posterRoot, { recursive: true });

const discovered = walk(videoRoot)
  .filter((filePath) => extname(filePath).toLowerCase() === ".mp4")
  .map((filePath) => {
    const relativeVideo = relative(join(projectRoot, "public"), filePath);
    const parts = relative(videoRoot, filePath).split(sep);
    const category = categories[parts[0]];
    if (!category) return null;
    const fileName = parts.at(-1);
    const id = createHash("sha1").update(relativeVideo).digest("hex").slice(0, 12);
    const assignedCategorySlugs =
      categoryOverrides[fileName] ?? categoryOverrides[id] ?? [category.slug];
    const assignedCategories = assignedCategorySlugs.map((slug) => {
      const assignedCategory = categoriesBySlug.get(slug);
      if (!assignedCategory) {
        throw new Error(`Unknown category "${slug}" assigned to ${fileName}`);
      }
      return assignedCategory;
    });

    const defaultStatus =
      parts[0] === "07-awards"
        ? parts[1] === "winners"
          ? "수상작"
          : "출품작"
        : null;
    const status = statusOverrides[fileName] ?? statusOverrides[id] ?? defaultStatus;
    const metadata = probe(filePath);
    const ratio = metadata.displayRatio;
    const orientation = ratio <= 1.08 ? "portrait" : "landscape";
    const posterRelative = join("posters", "auto", `${id}.jpg`);
    createPoster(
      filePath,
      join(projectRoot, "public", posterRelative),
      metadata.duration,
      metadata.displayRatio,
      posterTimeOverrides[fileName] ?? posterTimeOverrides[id],
    );

    return {
      id,
      fileName,
      src: publicUrl(join("videos", ...parts)),
      poster: publicUrl(posterRelative),
      category: category.slug,
      categoryLabel: category.label,
      categoryOrder: category.order,
      categories: assignedCategories.map((assignedCategory) => assignedCategory.slug),
      categoryLabels: assignedCategories.map((assignedCategory) => assignedCategory.label),
      status,
      orientation,
      width: metadata.width,
      height: metadata.height,
      duration: Math.round(metadata.duration),
      mtime: Math.round(statSync(filePath).mtimeMs),
    };
  })
  .filter(Boolean)
  .sort(
    (a, b) =>
      a.categoryOrder - b.categoryOrder ||
      a.fileName.localeCompare(b.fileName, "ko"),
  );

const awardCounters = { 출품작: 0, 수상작: 0 };
const catalog = discovered
  .map((item) => {
    let title = item.fileName.replace(/\.mp4$/i, "").replaceAll("_", " ").trim();
    if (item.category === "awards" && item.status) {
      const numberingStatus = item.fileName.startsWith("plab-winner-")
        ? "수상작"
        : item.fileName.startsWith("plab-submission-")
          ? "출품작"
          : item.status;
      awardCounters[numberingStatus] += 1;
      title = `P LAB 교육생 ${item.status} ${String(awardCounters[numberingStatus]).padStart(2, "0")}`;
    }
    title = titleOverrides[item.fileName] ?? titleOverrides[item.id] ?? title;
    const industries =
      industryOverrides[item.fileName] ?? industryOverrides[item.id] ?? [];
    const youtubeId =
      youtubeOverrides[item.fileName] ?? youtubeOverrides[item.id] ?? undefined;
    return { ...item, title, industries, ...(youtubeId ? { youtubeId } : {}) };
  });

const youtubeOnlyCatalog = youtubeOnlyVideos.map((entry) => {
  const category = categoriesBySlug.get(entry.category);
  if (!category) {
    throw new Error(`Unknown category "${entry.category}" in youtube-only-videos.json`);
  }
  const assignedCategorySlugs = entry.categories ?? [category.slug];
  const assignedCategories = assignedCategorySlugs.map((slug) => {
    const assigned = categoriesBySlug.get(slug);
    if (!assigned) throw new Error(`Unknown category "${slug}" in youtube-only-videos.json`);
    return assigned;
  });
  return {
    id: entry.id,
    fileName: entry.fileName,
    src: "",
    poster: entry.poster ?? `https://i.ytimg.com/vi/${entry.youtubeId}/hqdefault.jpg`,
    youtubeId: entry.youtubeId,
    category: category.slug,
    categoryLabel: category.label,
    categoryOrder: category.order,
    categories: assignedCategories.map((c) => c.slug),
    categoryLabels: assignedCategories.map((c) => c.label),
    status: entry.status ?? null,
    orientation: entry.orientation ?? "landscape",
    width: entry.width ?? 1920,
    height: entry.height ?? 1080,
    duration: entry.duration ?? 0,
    mtime: entry.mtime ?? Date.now(),
    title: entry.title,
    industries: entry.industries ?? [],
  };
});

const fullCatalog = [...catalog, ...youtubeOnlyCatalog].sort(
  (a, b) =>
    (b.mtime ?? 0) - (a.mtime ?? 0) ||
    a.categoryOrder - b.categoryOrder ||
    a.fileName.localeCompare(b.fileName, "ko"),
);

writeFileSync(outputPath, `${JSON.stringify(fullCatalog, null, 2)}\n`);
console.log(`Video catalog: ${fullCatalog.length} works`);
