export const editions = [
  {
    city: "Lahore", couple: "Meher & Ali", date: "12 December 2026",
    stories: [
      { photo: "lahore", headline: "Meher & Ali tie the knot", by: "Noor", y: 25,
        caption: "A shower of petals greeted the newlyweds as they stepped into the courtyard. Ali grinned, Meher laughed, and the band started up." },
      { photo: "dance", headline: "Grandma steals the dance floor", by: "Zara", y: 33,
        caption: "She taught the best man a step from 1962. By the second song, the whole table had joined in." },
      { photo: "courtyard", headline: "The courtyard lights up", caption: "A hundred tiny lights came on just as the sun disappeared.", by: "Imaan", y: 45 },
      { photo: "chai", headline: "The cousins sneak a second dessert", caption: "Someone found a tray of sweets while the tables were being cleared.", by: "Sana", y: 45 },
    ],
  },
  {
    city: "Brooklyn", couple: "Rae & James", date: "10 October 2026",
    stories: [
      { photo: "brooklyn", headline: "Confetti stops traffic on the block", by: "Lou", y: 26,
        caption: "A whole row of neighbours leaned out of their windows as Rae and James came down the steps." },
      { photo: "friends", headline: "One last song turns into five", by: "Cass", y: 40,
        caption: "The band had already packed up. Then somebody found a speaker and the cousins took over." },
      { photo: "loft-toast", headline: "The loudest toast of the night", caption: "Three tables clinked glasses before anyone could finish the speech.", by: "Jo", y: 45 },
      { photo: "loft-cake", headline: "The cake gets a standing ovation", caption: "The server had barely reached the dance floor before everyone started cheering.", by: "Alex", y: 45 },
    ],
  },
  {
    city: "Tuscany", couple: "Sofia & Luca", date: "20 June 2026",
    stories: [
      { photo: "tuscany", headline: "The newlyweds take the scenic route", by: "Giulia", y: 36,
        caption: "Sofia and Luca borrowed her grandfather’s convertible for a lap of the village. They came back with gelato." },
      { photo: "toast", headline: "A toast under the olive trees", by: "Elena", y: 60,
        caption: "Halfway through dinner, three generations raised their glasses to the couple who brought them together." },
      { photo: "accordion", headline: "An encore under the olive trees", caption: "The accordion player took one last request as the candles burned low.", by: "Pietro", y: 45 },
      { photo: "olive-dinner", headline: "Dinner lasts until the hills go dark", caption: "Guests moved their chairs closer as the conversation carried on.", by: "Martina", y: 45 },
    ],
  },
];

export type Edition = (typeof editions)[number];
export type Story = Edition["stories"][number];
export const imagePath = (photo: string) => "/weddings/" + photo + ".webp";
