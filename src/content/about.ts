export interface DossierEntry {
  label: string
  value: string
}

export const aboutCopy = {
  lead: "Hi, I'm UnoxyRich. I like turning rough ideas into things people can actually use.",
  emphasis:
    'I build clean web pages, practical tools, motion edits, and quick experiments that feel considered instead of merely loud.',
  closing:
    'Most of my work starts fast, shifts shape as I test it, and earns its keep by being put to real use.',
  dossier: [
    {
      label: 'Craft',
      value: 'Vibe coder, web designer, and video editor',
    },
    {
      label: 'Approach',
      value: 'Fast prototypes, simple interfaces, practical output',
    },
    {
      label: 'Currently',
      value: 'Watching Classroom of the Elite and playing Black Souls',
    },
    {
      label: 'Soundtrack',
      value: 'Vocaloid and phonk while building or cutting video',
    },
  ] satisfies DossierEntry[],
}
