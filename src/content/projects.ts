export interface ProjectSubLink {
  label: string
  url: string
}

export interface Project {
  title: string
  zhSubtitle?: string
  category: string
  description: string
  url: string
  repoLabel: string
  liveUrl?: string
  liveLabel?: string
  award?: string
  stars?: number
  language?: string
  pinned?: boolean
  featured?: boolean
  surface?: 'alabaster' | 'obsidian'
  subLinks?: ProjectSubLink[]
}

export const projects: Project[] = [
  {
    title: 'ReHoYo',
    zhSubtitle: '发行方案 Agent + 角色共生式发行系统',
    category: 'AI Publishing System',
    award: 'AdventureX 2026 miHoYo Track · First Prize',
    description:
      'An integrated global release-strategy agent and character-symbiotic distribution platform, turning version assets into localized publishing plans and interactive character touchpoints.',
    url: 'https://github.com/MihYux/ReHoYo',
    repoLabel: 'MihYux / ReHoYo',
    liveUrl: 'https://rehoyo.ccwu.cc',
    liveLabel: 'rehoyo.ccwu.cc',
    stars: 5,
    language: 'TypeScript',
    pinned: true,
    featured: true,
    surface: 'alabaster',
  },
  {
    title: 'SyntaxSenpai',
    category: 'AI Agent Companion',
    description:
      'A dating app for coders where you pick your waifu, and she becomes a local AI agent on your device with computer-use and browser automation in her own personality.',
    url: 'https://github.com/404-Waifu-Not-Found/SyntaxSenpai',
    repoLabel: '404-Waifu-Not-Found / SyntaxSenpai',
    stars: 7,
    language: 'TypeScript',
    pinned: true,
    featured: true,
    surface: 'obsidian',
  },
  {
    title: 'Lingo Stream',
    category: 'Language Immersion',
    award: 'HackMIT China 2026 · First Place',
    description:
      'Chrome extension that turns YouTube videos into a lightweight language learning workflow through subtitle-based micro-immersion.',
    url: 'https://github.com/404-Waifu-Not-Found/HackMITChina2026',
    repoLabel: '404-Waifu-Not-Found / HackMITChina2026',
    stars: 4,
    language: 'JavaScript',
  },
  {
    title: 'AnimeHeaven Suite',
    category: 'Cross-Platform Streaming',
    description:
      'Native anime streaming clients across iOS, iPadOS, Android phones, and Android TV, built around a shared 6-pillar streaming engine in Swift 6 and Kotlin.',
    url: 'https://github.com/UnoxyRich/animeheaven-ios',
    repoLabel: 'UnoxyRich / animeheaven-*',
    language: 'Swift / Kotlin',
    pinned: true,
    subLinks: [
      { label: 'iOS', url: 'https://github.com/UnoxyRich/animeheaven-ios' },
      { label: 'Android', url: 'https://github.com/UnoxyRich/animeheaven-android' },
      { label: 'Android TV', url: 'https://github.com/UnoxyRich/animeheaven-tv' },
    ],
  },
  {
    title: 'CC Westward',
    category: 'Developer CLI',
    description:
      'Lightweight open-source CLI wrapper (npm i -g cc-westward) that launches Claude Code inside a sticky random US IANA timezone without altering system time.',
    url: 'https://github.com/UnoxyRich/cc-westward',
    repoLabel: 'UnoxyRich / cc-westward',
    stars: 4,
    language: 'JavaScript',
    pinned: true,
  },
  {
    title: 'ClipQuest',
    category: 'Interactive Learning',
    description:
      'Paste any public YouTube lesson to build an evidence-based interactive quiz right in the browser with immediate feedback.',
    url: 'https://github.com/404-Waifu-Not-Found/HHCC2026',
    repoLabel: '404-Waifu-Not-Found / HHCC2026',
    liveUrl: 'https://clipquest.ccwu.cc',
    liveLabel: 'clipquest.ccwu.cc',
    language: 'TypeScript',
  },
  {
    title: 'NetAtlas',
    category: 'Network Topology',
    description:
      'Live terminal map of connected and reachable routed IPv4 networks, running continuous discovery across ARP, nmap, and NetBIOS.',
    url: 'https://github.com/UnoxyRich/NetAtlas',
    repoLabel: 'UnoxyRich / NetAtlas',
    language: 'Rust',
  },
  {
    title: 'Egresslyzer',
    category: 'Network Diagnostics',
    description:
      'Inspect local and outbound IPs, DNS egress, routing behavior, CDN hit nodes, WebRTC UDP exposure, and IP intelligence in one workspace.',
    url: 'https://github.com/TheKetchupBottle/Egresslyzer',
    repoLabel: 'TheKetchupBottle / Egresslyzer',
    language: 'JavaScript',
  },
]
