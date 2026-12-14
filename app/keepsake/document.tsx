import { designs, type Design, type PrintType } from "./design";
import path from "node:path";
import { Document, Font, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { longestWord, insidePhotoWidth } from "./pagination";
import type { loadPrintEdition, PrintStory } from "./server";

const fonts = path.join(process.cwd(), "node_modules", "@fontsource");
const families = ["Newsreader", "Newsreader Extended", "Newsreader Vietnamese", "Noto Arabic", "Helvetica"];
const mastheadFamilies = ["Unifraktur", ...families];

Font.register({
  family: "Unifraktur",
  src: path.join(fonts, "unifrakturmaguntia", "files", "unifrakturmaguntia-latin-400-normal.woff"),
});
for (const [family, source, subset] of [
  ["Newsreader", "newsreader", "latin"],
  ["Newsreader Extended", "newsreader", "latin-ext"],
  ["Newsreader Vietnamese", "newsreader", "vietnamese"],
  ["Noto Arabic", "noto-sans-arabic", "arabic"],
]) {
  Font.register({
    family,
    fonts: [400, 600].map((fontWeight) => ({
      fontWeight,
      src: path.join(fonts, source, "files", `${source}-${subset}-${fontWeight}-normal.woff`),
    })),
  });
}

const ink = "#1e1c18";
const red = "#ac2c27";
const muted = "#565b59";
const rule = "#b6b1a6";
const margins = 35;
const a4 = { width: 595.28, height: 841.89 };

const styles = StyleSheet.create({
  page: {
    padding: margins,
    paddingBottom: 58,
    minHeight: a4.height,
    maxHeight: a4.height,
    backgroundColor: "#ffffff",
    color: ink,
    fontFamily: families,
    fontSize: 13,
    lineHeight: 1.22,
  },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  coverMeta: { flexShrink: 0 },
  names: { fontSize: 11, fontWeight: 600, width: "73%", flexShrink: 0 },
  coverLabel: { color: red, fontFamily: "Helvetica", fontSize: 9, textAlign: "right" },
  masthead: {
    fontFamily: mastheadFamilies,
    textAlign: "center",
    lineHeight: 1.18,
    marginTop: 10,
    marginBottom: 9,
    flexShrink: 0,
  },
  dateRow: {
    borderTopWidth: 2,
    borderTopColor: ink,
    borderBottomWidth: 0.5,
    borderBottomColor: ink,
    marginTop: 2,
    paddingVertical: 5,
    marginBottom: 15,
    flexShrink: 0,
  },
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
  coverBriefs: { marginTop: 16, paddingTop: 10, borderTopWidth: 1, flexDirection: "row", gap: 15 },
  compactRow: { flexDirection: "row", alignItems: "flex-start", gap: 15, paddingTop: 10, paddingBottom: 10, borderBottomWidth: 0.5 },
  compactColumn: { width: 255, flexShrink: 0 },
  briefColumn: { flexDirection: "row", width: 255, gap: 8 },
  briefCopy: { flex: 1, minWidth: 0 },
  compactHeadline: { fontWeight: 600, fontSize: 16, lineHeight: 1.12 },
  compactText: { fontSize: 11, marginTop: 4, lineHeight: 1.23 },
  compactByline: { fontSize: 9, marginTop: 4 },
  sectionTitle: { fontSize: 36, fontWeight: 600, lineHeight: 1.08, marginBottom: 11 },
  message: { borderTopWidth: 0.5, paddingTop: 12, paddingBottom: 17 },
  gameRow: { borderTopWidth: 0.5, paddingVertical: 10 },
  gameOptions: { flexDirection: "row", gap: 20, marginTop: 7 },
  gameOption: { flexDirection: "row", alignItems: "center", gap: 7, maxWidth: "47%" },
  gameBox: { width: 10, height: 10, borderWidth: 0.7, flexShrink: 0 },
  folio: {
    position: "absolute",
    left: margins,
    right: margins,
    bottom: 28,
    borderTopWidth: 0.5,
    borderTopColor: rule,
    paddingTop: 6,
  },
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
  for (let index = 0; index < characters.length; index += 5)
    parts.push(characters.slice(index, index + 5).join(""));
  return parts;
}

Font.registerHyphenationCallback(breakLongWord);

function headlineSize(value: string, large: boolean) {
  if (longestWord(value) >= 30) return large ? 24 : 16;
  if (large) return value.length > 58 ? 34 : value.length > 36 ? 42 : 45;
  return value.length > 62 ? 19 : value.length > 42 ? 23 : 28;
}

function Footer({
  label,
  number,
  total,
  design,
}: {
  design: Design;
  label: string;
  number: number;
  total: number;
}) {
  return (
    <View style={[styles.row, styles.folio]}>
      <Text style={[styles.folioCopy, { color: designs[design].ink }]}>{label} | Guestpaper</Text>
      <Text style={[styles.folioCopy, { color: designs[design].ink }]}>
        {number} / {total}
      </Text>
    </View>
  );
}

function StoryCopy({
  story,
  large,
  design,
  typography,
  accent,
}: {
  design: Design;
  typography: PrintType;
  accent: string;
  story: PrintStory;
  large: boolean;
}) {
  const centered = large && (design === "garden" || design === "rose" || design === "postcard");
  const tone = { color: designs[design].ink, textAlign: centered ? ("center" as const) : ("left" as const) };
  const headline = copy(story.headline);
  const arabic = /\p{Script=Arabic}/u.test(headline);
  return (
    <>
      <Text
        style={[
          large ? styles.largeHeadline : styles.dispatchHeadline,
          tone,
          {
            fontSize: headlineSize(headline, large) * (design === "classic" ? 1 : 0.88),
            ...(typography === "sans" || (typography === "theme" && design === "modern")
              ? { fontFamily: ["Helvetica-Bold", ...families] }
              : {}),
          },
          ...(arabic ? [{ lineHeight: 1.49 }] : []),
        ]}
      >
        {headline}
      </Text>
      {story.byline && <Text style={[styles.byline, tone, { color: accent }]}>By {copy(story.byline)}</Text>}
      {story.caption && (
        <Text
          style={[
            styles.body,
            large ? styles.coverBody : styles.dispatchBody,
            tone,
            ...(centered ? [{ maxWidth: 525 }] : []),
            ...(story.caption.length > 180 ? [{ fontSize: 12, maxWidth: 510 }] : []),
          ]}
        >
          {copy(story.caption)}
        </Text>
      )}
    </>
  );
}

export function EditionDocument({ issue }: { issue: Issue }) {
  const { design, typography, accent } = issue.options;
  const theme = { ...designs[design], accent: accent || designs[design].accent };
  const modern = design === "modern";
  const framed = design === "garden" || design === "rose";
  const postcard = design === "postcard";
  const gazette = design === "gazette";
  const sheet = [styles.page, { backgroundColor: theme.paper, color: theme.ink }];
  const frame = framed ? (
    <View
      fixed
      style={{
        position: "absolute",
        top: 16,
        left: 16,
        right: 16,
        bottom: 16,
        borderWidth: 0.8,
        borderColor: theme.accent,
        borderRadius: design === "rose" ? 24 : 0,
      }}
    />
  ) : null;
  function feature(story: PrintStory) {
    if (design === "night" && story.image && story.caption.length <= 155 && longestWord(story.headline) < 25) {
      return (
        <View style={{ flexDirection: "row", alignItems: "center", columnGap: 20, marginTop: 14 }}>
          <Image src={story.image} style={{ width: 276, height: 375, objectFit: "cover" }} />
          <View style={{ flex: 1 }}>
            <View style={{ width: 45, height: 2, backgroundColor: theme.accent, marginBottom: 15 }} />
            <StoryCopy design={design} typography={typography} accent={theme.accent} story={story} large={false} />
          </View>
        </View>
      );
    }
    const photo = story.image && (
      <Image
        src={story.image}
        style={[
          styles.coverPhoto,
          {
            height: story.imageHeight,
            marginTop: modern ? 14 : 0,
            width: design === "rose" ? "84%" : "100%",
            alignSelf: "center",
            borderTopLeftRadius: design === "rose" ? 205 : 0,
            borderTopRightRadius: design === "rose" ? 205 : 0,
          },
        ]}
      />
    );
    return (
      <View style={{ flexShrink: 0 }}>
        {!modern && photo}
        <StoryCopy design={design} typography={typography} accent={theme.accent} story={story} large />
        {modern && photo}
        {design === "garden" && story.caption.length < 160 && (
          <View
            style={{
              alignSelf: "center",
              marginTop: 20,
              flexDirection: "row",
              alignItems: "center",
              columnGap: 8,
            }}
          >
            <View style={{ backgroundColor: theme.accent, width: 50, height: 0.6 }} />
            <View style={{ width: 8, height: 8, transform: "rotate(45deg)", backgroundColor: theme.accent }} />
            <View style={{ backgroundColor: theme.accent, width: 50, height: 0.6 }} />
          </View>
        )}
      </View>
    );
  }
  function compactStory(story: PrintStory, brief = false) {
    const text = copy(story.headline);
    return (
      <View key={story.id} style={brief ? styles.briefColumn : styles.compactColumn}>
        {story.image && <Image src={story.image} style={{
          width: brief ? 76 : "100%", height: story.imageHeight, objectFit: "cover", marginBottom: brief ? 0 : 6,
        }} />}
        <View style={brief ? styles.briefCopy : undefined}>
          <Text style={[styles.compactHeadline, { fontSize: brief ? 14 : text.length > 55 ? 15 : 18 }]}>{text}</Text>
          {story.byline && <Text style={[styles.compactByline, { color: theme.accent }]}>By {copy(story.byline)}</Text>}
          {story.caption && <Text style={styles.compactText}>{copy(story.caption)}</Text>}
        </View>
      </View>
    );
  }
  const label =
    issue.mode === "Demo wedding"
      ? "Demo edition"
      : issue.mode === "Wedding Edition"
        ? "Wedding Edition"
        : "Rehearsal edition";
  const messagesPerPage = 6;
  const messagePages = Array.from({ length: Math.ceil(issue.messages.length / messagesPerPage) }, (_, index) =>
    issue.messages.slice(index * messagesPerPage, (index + 1) * messagesPerPage));
  const results=issue.resultRows??[];
  const attachResults=results.length>0&&(messagePages.at(-1)?.length??7)<=2;
  const resultTable=results.length>0&&<View style={{marginTop:18}}>
    <Text style={[styles.sectionTitle,{fontSize:18,marginBottom:7}]}>Game results</Text>
    <View style={{flexDirection:"row",fontSize:10,borderBottomWidth:1,paddingBottom:5}}>
      <Text style={{width:"48%"}}>Question</Text><Text style={{width:"13%"}}>{copy(issue.partners[0])}</Text>
      <Text style={{width:"13%"}}>{copy(issue.partners[1])}</Text><Text style={{width:"26%"}}>The couple picked</Text>
    </View>
    {results.map((row,index)=><View key={index} style={{flexDirection:"row",fontSize:10,borderBottomWidth:.4,paddingVertical:5}}>
      <Text style={{width:"48%",paddingRight:8}}>{copy(row.prompt)}</Text><Text style={{width:"13%"}}>{row.first}</Text>
      <Text style={{width:"13%"}}>{row.second}</Text><Text style={{width:"26%"}}>{copy(row.couple)}</Text>
    </View>)}
  </View>;
  const total = issue.pages.length + 1 + messagePages.length + Number(issue.options.game.length > 0)
    + Number(results.length>0&&!attachResults);
  const abbreviated = issue.partners.some(name => name.length > 24);
  const choices = abbreviated ? ["A", "B"] : issue.partners;
  const masthead = copy(issue.masthead);
  const mastheadLong = longestWord(masthead) >= 26;
  const mastheadSize = mastheadLong ? 23 : masthead.length > 45 ? 29 : masthead.length > 30 ? 38 : 41;
  const mastheadFont =
    typography === "sans" || (typography === "theme" && modern)
      ? ["Helvetica-Bold", ...families]
      : !mastheadLong && (typography === "blackletter" || (typography === "theme" && design === "classic"))
        ? mastheadFamilies
        : families;
  const names = copy(issue.names);
  const namesHeight = longestWord(names) >= 28 ? 58 : names.length > 56 ? 30 : undefined;
  const insideHeader = (
    <View style={[styles.row, styles.insideHeader, { borderBottomColor: theme.accent }]}>
      <Text style={[styles.insideMasthead, { fontSize: mastheadLong || masthead.length > 45 ? 14 : 20, fontFamily: mastheadFont }]}>
        {masthead}
      </Text>
      <Text style={[styles.date, { color: theme.ink }]}>{issue.date}</Text>
    </View>
  );
  const rehearsalMark = issue.mode === "Rehearsal" && (
    <Text style={{
      position: "absolute", top: 420, left: 0, width: a4.width, textAlign: "center",
      fontFamily: "Helvetica-Bold", fontSize: 38, color: "#57514a", opacity: 0.18,
      transform: "rotate(-25deg)",
    }}>
      Rehearsal preview
    </Text>
  );
  return (
    <Document title={masthead} subject={`${label} for ${issue.names}`} creator="Guestpaper" language="en">
      <Page size={a4} style={sheet} wrap={false}>
        {frame}
        <View style={[styles.row, styles.coverMeta, { minHeight: namesHeight }]}>
          <Text style={styles.names}>{names}</Text>
          <Text style={[styles.coverLabel, { color: theme.accent }]}>{label}</Text>
        </View>
        <Text
          style={[
            styles.masthead,
            {
              fontSize: mastheadSize * (modern ? 0.83 : 1),
              fontWeight: design === "night" ? 600 : 400,
              textAlign: modern ? "left" : "center",
              fontFamily: mastheadFont,
            },
          ]}
        >
          {masthead}
        </Text>
        <View
          style={[
            styles.row,
            styles.dateRow,
            {
              borderTopColor: theme.ink,
              borderBottomColor: theme.accent,
              borderTopWidth: modern ? 6 : 2,
              ...(postcard ? { backgroundColor: "#efe1cd", paddingHorizontal: 10 } : {}),
            },
          ]}
        >
          {issue.venue && <Text style={styles.venue}>{copy(issue.venue)}</Text>}
          <Text style={[styles.date, { color: theme.ink }]}>{issue.date}</Text>
        </View>
        {issue.cover ? (
          feature(issue.cover)
        ) : (
          <View style={styles.empty}>
            <Text style={[styles.largeHeadline, styles.emptyHeadline, { fontSize: headlineSize(names, true) }]}>
              {names}
            </Text>
            <Text style={[styles.emptySubhead, { color: theme.accent }]}>The wedding edition</Text>
          </View>
        )}
        {issue.briefs.length > 0 && (
          <View style={[styles.coverBriefs, { borderTopColor: theme.accent }]}>
            {issue.briefs.map(story => compactStory(story, true))}
          </View>
        )}
        {issue.editorNote && (
          <View style={styles.note}>
            <Text style={[styles.noteLabel, { color: theme.accent }]}>Editor&apos;s note</Text>
            <Text>{copy(issue.editorNote)}</Text>
          </View>
        )}
        <Footer design={design} label={label} number={1} total={total} />
        {rehearsalMark}
      </Page>
      {issue.pages.map((stories, index) => (
        <Page key={stories[0].id} size={a4} style={sheet} wrap={false}>
          {frame}
          {insideHeader}
          {issue.compact ? (
            Array.from({ length: Math.ceil(stories.length / 2) }, (_, row) => (
              <View key={stories[row * 2].id} style={[styles.compactRow, { borderBottomColor: theme.accent }]}>
                {stories.slice(row * 2, row * 2 + 2).map(story => compactStory(story))}
                {!stories[row * 2 + 1] && <View style={styles.compactColumn} />}
              </View>
            ))
          ) : stories.length === 1 ? (
            feature(stories[0])
          ) : (
            <View
              style={[
                styles.insideStories,
                ...(gazette
                  ? [{ flexDirection: "row" as const, gap: 16, alignItems: "flex-start" as const }]
                  : []),
              ]}
            >
              {stories.map((story, position) => (
                <View
                  key={story.id}
                  style={[
                    styles.dispatch,
                    { flexDirection: modern || (framed && position === 1) ? "row-reverse" : "row" },
                    ...(gazette ? [{ flexDirection: "column" as const, alignItems: "stretch" as const }] : []),
                    ...(position && !gazette ? [styles.dispatchRule] : []),
                  ]}
                >
                  {story.image && (
                    <Image
                      src={story.image}
                      style={[
                        styles.dispatchImage,
                        { height: story.imageHeight, ...(gazette ? { width: "100%", marginBottom: 12 } : {}) },
                      ]}
                    />
                  )}
                  <View style={styles.dispatchCopy}>
                    <StoryCopy
                      design={design}
                      typography={typography}
                      accent={theme.accent}
                      story={story}
                      large={false}
                    />
                  </View>
                </View>
              ))}
            </View>
          )}
          <Footer design={design} label={label} number={index + 2} total={total} />
          {rehearsalMark}
        </Page>
      ))}
      {messagePages.map((messages, index) => (
        <Page key={"messages-" + index} size={a4} style={sheet} wrap={false}>
          {frame}
          {insideHeader}
          <Text style={styles.sectionTitle}>From your guests</Text>
          {messages.map(({ caption, byline }, position) => (
            <View key={position} style={[styles.message, { borderTopColor: theme.accent }]}>
              <Text style={{ fontSize: 16, lineHeight: 1.25 }}>{copy(caption)}</Text>
              <Text style={[styles.byline, { color: theme.accent }]}>{copy(byline) || "A wedding guest"}</Text>
            </View>
          ))}
          {attachResults&&index===messagePages.length-1&&resultTable}
          <Footer design={design} label={label} number={2 + issue.pages.length + index} total={total} />
          {rehearsalMark}
        </Page>
      ))}
      {!attachResults&&results.length>0&&<Page size={a4} style={sheet} wrap={false}>
        {frame}{insideHeader}{resultTable}
        <Footer design={design} label={label} number={1+issue.pages.length+messagePages.length+1} total={total}/>{rehearsalMark}
      </Page>}
      {issue.options.game.length > 0 && (
        <Page size={a4} style={sheet} wrap={false}>
          {frame}
          {insideHeader}
          <Text style={styles.sectionTitle}>Who’s more likely to…?</Text>
          <Text style={{ marginBottom: 13 }}>Pick one person for each question, then check the couple’s answers.</Text>
          {abbreviated && <Text style={{ marginBottom: 10 }}>A. {copy(issue.partners[0])}   |   B. {copy(issue.partners[1])}</Text>}
          {issue.options.game.map(({ prompt }, index) => (
            <View key={index} style={[styles.gameRow, { borderTopColor: theme.accent }]}>
              <Text style={[styles.compactHeadline, { fontSize: prompt.length > 75 ? 15 : 16 }]}>{index + 1}. {copy(prompt)}</Text>
              <View style={styles.gameOptions}>
                {choices.map((choice, position) => (
                  <View key={position} style={styles.gameOption}>
                    <View style={[styles.gameBox, { borderColor: theme.ink }]} />
                    <Text>{copy(choice)}</Text>
                  </View>
                ))}
              </View>
            </View>
          ))}
          <View style={[styles.note, { borderTopColor: theme.accent }]}>
            <Text style={[styles.noteLabel, { color: theme.accent }]}>The couple’s answer key</Text>
            <Text>{issue.options.game.map(({ answer }, index) => `${index + 1}. ${copy(choices[answer === "first" ? 0 : 1])}`).join("   |   ")}</Text>
          </View>
          <Footer design={design} label={label} number={total} total={total} />
          {rehearsalMark}
        </Page>
      )}
    </Document>
  );
}
