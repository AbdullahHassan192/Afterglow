import path from "node:path";
import { Document, Font, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { longestWord, insidePhotoWidth } from "./pagination";
import type { loadPrintEdition, PrintStory } from "./server";

const fonts = path.join(process.cwd(), "node_modules", "@fontsource");
const families = ["Newsreader", "Newsreader Extended", "Newsreader Vietnamese", "Noto Arabic", "Helvetica"];
const mastheadFamilies = ["Unifraktur", ...families];

Font.register({ family: "Unifraktur", src: path.join(fonts, "unifrakturmaguntia", "files", "unifrakturmaguntia-latin-400-normal.woff") });
for (const [family, source, subset] of [
  ["Newsreader", "newsreader", "latin"],
  ["Newsreader Extended", "newsreader", "latin-ext"],
  ["Newsreader Vietnamese", "newsreader", "vietnamese"],
  ["Noto Arabic", "noto-sans-arabic", "arabic"],
]) {
  Font.register({ family, fonts: [400, 600].map(fontWeight => ({
    fontWeight, src: path.join(fonts, source, "files", `${source}-${subset}-${fontWeight}-normal.woff`),
  })) });
}

const ink = "#1e1c18";
const red = "#ac2c27";
const muted = "#565b59";
const rule = "#b6b1a6";
const margins = 35;
const a4 = { width: 595.28, height: 841.89 };

const styles = StyleSheet.create({
  page: { padding: margins, paddingBottom: 58, minHeight: a4.height, maxHeight: a4.height, backgroundColor: "#ffffff", color: ink,
    fontFamily: families, fontSize: 13, lineHeight: 1.22 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  coverMeta: { flexShrink: 0 },
  names: { fontSize: 11, fontWeight: 600, width: "73%", flexShrink: 0 },
  coverLabel: { color: red, fontFamily: "Helvetica", fontSize: 9, textAlign: "right" },
  masthead: { fontFamily: mastheadFamilies, textAlign: "center", lineHeight: 1.18, marginTop: 10, marginBottom: 9, flexShrink: 0 },
  dateRow: { borderTopWidth: 2, borderTopColor: ink, borderBottomWidth: 0.5, borderBottomColor: ink,
    marginTop: 2, paddingVertical: 5, marginBottom: 15, flexShrink: 0 },
  venue: { fontSize: 10.5, width: "65%" },
  date: { fontFamily: "Helvetica", fontSize: 8.5, color: muted, marginLeft: "auto" },
  coverPhoto: { width: "100%", objectFit: "cover", marginBottom: 11 },
  largeHeadline: { fontWeight: 600, lineHeight: 1.08, flexShrink: 0 },
  byline: { color: muted, marginTop: 5, fontSize: 10, flexShrink: 0 },
  body: { marginTop: 6, lineHeight: 1.25, flexShrink: 0 },
  coverBody: { maxWidth: 460, fontSize: 14 },
  note: { borderTopWidth: 0.5, borderTopColor: rule, marginTop: 16, paddingTop: 8, flexShrink: 0 },
  noteLabel: { fontFamily: "Helvetica", color: red, fontSize: 9, marginBottom: 4 },
  empty: { flexGrow: 1, justifyContent: "center", alignItems: "center", paddingBottom: 30 },
  emptyHeadline: { textAlign: "center" },
  emptySubhead: { color: red, fontSize: 15, marginTop: 8, textAlign: "center" },
  insideHeader: { borderBottomWidth: 1, borderBottomColor: ink, paddingBottom: 7, marginBottom: 17 },
  insideMasthead: { fontFamily: mastheadFamilies, width: "74%", flexShrink: 0 },
  insideStories: { flex: 1 },
  dispatch: { flex: 1, flexDirection: "row", alignItems: "center", columnGap: 19, paddingVertical: 14 },
  dispatchRule: { borderTopWidth: 0.5, borderTopColor: rule },
  dispatchImage: { width: insidePhotoWidth, objectFit: "cover" },
  dispatchCopy: { flex: 1, alignSelf: "center" },
  dispatchHeadline: { fontWeight: 600, lineHeight: 1.12, flexShrink: 0 },
  dispatchBody: { fontSize: 12, lineHeight: 1.21 },
  soloPhoto: { width: "100%", objectFit: "cover", marginBottom: 14 },
  folio: { position: "absolute", left: margins, right: margins, bottom: 28,
    borderTopWidth: 0.5, borderTopColor: rule, paddingTop: 6 },
  folioCopy: { fontFamily: "Helvetica", fontSize: 8, color: muted },
});

type Issue = Awaited<ReturnType<typeof loadPrintEdition>>;

function copy(value: string) {
  return value.replace(/\s+/gu, " ").trim();
}

// Give long unbroken names and URLs places to wrap without clipping a column.
function breakLongWord(word: string) {
  const characters = Array.from(word);
  if (characters.length < 20) return [word];
  const parts: string[] = [];
  for (let index = 0; index < characters.length; index += 5) parts.push(characters.slice(index, index + 5).join(""));
  return parts;
}

Font.registerHyphenationCallback(breakLongWord);

function headlineSize(value: string, large: boolean) {
  if (longestWord(value) >= 30) return large ? 24 : 16;
  if (large) return value.length > 58 ? 34 : value.length > 36 ? 42 : 51;
  return value.length > 62 ? 19 : value.length > 42 ? 23 : 28;
}

function Footer({ label, number, total }: { label: string; number: number; total: number }) {
  return <View style={[styles.row, styles.folio]}>
    <Text style={styles.folioCopy}>{label} | Guestpaper</Text>
    <Text style={styles.folioCopy}>{number} / {total}</Text>
  </View>;
}

function StoryCopy({ story, large }: { story: PrintStory; large: boolean }) {
  const headline = copy(story.headline);
  const arabic = /\p{Script=Arabic}/u.test(headline);
  return <>
    <Text style={[large ? styles.largeHeadline : styles.dispatchHeadline, { fontSize: headlineSize(headline, large) },
      ...(arabic ? [{ lineHeight: 1.49 }] : [])]}>{headline}</Text>
    {story.byline && <Text style={styles.byline}>By {copy(story.byline)}</Text>}
    {story.caption && <Text style={[styles.body, large ? styles.coverBody : styles.dispatchBody,
      ...(story.caption.length > 180 ? [{ fontSize: 12, maxWidth: 510 }] : [])]}>{copy(story.caption)}</Text>}
  </>;
}

export function EditionDocument({ issue }: { issue: Issue }) {
  const label = issue.mode === "Demo wedding" ? "Demo edition" : issue.mode==="Wedding Edition" ? "Wedding Edition" : "Rehearsal edition";
  const total = issue.pages.length + 1;
  const masthead = copy(issue.masthead);
  const mastheadLong = longestWord(masthead) >= 26;
  const mastheadSize = mastheadLong ? 23 : masthead.length > 45 ? 29 : masthead.length > 30 ? 38 : 41;
  const mastheadFont = mastheadLong ? families : mastheadFamilies;
  const names = copy(issue.names);
  const namesHeight = longestWord(names) >= 28 ? 58 : names.length > 56 ? 30 : undefined;
  return <Document title={masthead} subject={`${label} for ${issue.names}`} creator="Guestpaper" language="en">
    <Page size={a4} style={styles.page} wrap={false}>
      <View style={[styles.row, styles.coverMeta, { minHeight: namesHeight }]}>
        <Text style={styles.names}>{names}</Text>
        <Text style={styles.coverLabel}>{label}</Text>
      </View>
      <Text style={[styles.masthead, { fontSize: mastheadSize, fontFamily: mastheadFont }]}>{masthead}</Text>
      <View style={[styles.row, styles.dateRow]}>
        {issue.venue && <Text style={styles.venue}>{copy(issue.venue)}</Text>}
        <Text style={styles.date}>{issue.date}</Text>
      </View>
      {issue.cover ? <View style={{ flexShrink: 0 }}>
        {issue.cover.image && <Image src={issue.cover.image} style={[styles.coverPhoto, { height: issue.cover.imageHeight }]} />}
        <StoryCopy story={issue.cover} large />
      </View> : <View style={styles.empty}>
        <Text style={[styles.largeHeadline, styles.emptyHeadline, { fontSize: headlineSize(names, true) }]}>{names}</Text>
        <Text style={styles.emptySubhead}>The wedding edition</Text>
      </View>}
      {issue.editorNote && <View style={styles.note}>
        <Text style={styles.noteLabel}>Editor&apos;s note</Text>
        <Text>{copy(issue.editorNote)}</Text>
      </View>}
      <Footer label={label} number={1} total={total} />
    </Page>
    {issue.pages.map((stories, index) => <Page key={stories[0].id} size={a4} style={styles.page} wrap={false}>
      <View style={[styles.row, styles.insideHeader]}>
        <Text style={[styles.insideMasthead, { fontSize: mastheadLong || masthead.length > 45 ? 14 : 20, fontFamily: mastheadFont }]}>{masthead}</Text>
        <Text style={styles.date}>{issue.date}</Text>
      </View>
      {stories.length === 1 ? <View>
        {stories[0].image && <Image src={stories[0].image} style={[styles.soloPhoto, { height: stories[0].imageHeight }]} />}
        <StoryCopy story={stories[0]} large />
      </View> : <View style={styles.insideStories}>
        {stories.map((story, position) => <View key={story.id} style={[styles.dispatch, ...(position ? [styles.dispatchRule] : [])]}>
          {story.image && <Image src={story.image} style={[styles.dispatchImage, { height: story.imageHeight }]} />}
          <View style={styles.dispatchCopy}><StoryCopy story={story} large={false} /></View>
        </View>)}
      </View>}
      <Footer label={label} number={index + 2} total={total} />
    </Page>)}
  </Document>;
}
