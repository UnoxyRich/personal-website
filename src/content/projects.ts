export interface Project {
  title: string
  zhSubtitle?: string
  category: string
  description: string
  url: string
  repoLabel: string
  featured?: boolean
  surface?: 'alabaster' | 'obsidian'
}

export const projects: Project[] = [
  {
    title: 'SyntaxSenpai',
    category: 'AI Agent Companion',
    description:
      'A dating app for coders where you pick your waifu, and she becomes your AI agent living on your device, completing tasks, and interacting in her own personality.',
    url: 'https://github.com/404-Waifu-Not-Found/SyntaxSenpai',
    repoLabel: '404-Waifu-Not-Found / SyntaxSenpai',
    featured: true,
    surface: 'alabaster',
  },
  {
    title: 'Egresslyzer',
    category: 'Network Diagnostics',
    description:
      'A network diagnostics tool for inspecting your local IP, outbound IPs, DNS egress, routing behavior, CDN hit nodes, WebRTC UDP exposure, and IP intelligence in one place.',
    url: 'https://github.com/TheKetchupBottle/Egresslyzer',
    repoLabel: 'TheKetchupBottle / Egresslyzer',
    featured: true,
    surface: 'obsidian',
  },
  {
    title: 'Lingo Stream',
    category: 'Language Immersion',
    description:
      'Turns YouTube videos into a lightweight language learning experience through subtitle-based micro-immersion.',
    url: 'https://github.com/404-Waifu-Not-Found/HackMITChina2026',
    repoLabel: '404-Waifu-Not-Found / HackMITChina2026',
  },
  {
    title: 'LPTI',
    zhSubtitle: '谁是你的二次元老婆？',
    category: 'Interactive Quiz',
    description:
      'A personality quiz that outputs your anime waifu match based on your watch profile.',
    url: 'https://github.com/404-Waifu-Not-Found/whoisyourwaifu',
    repoLabel: '404-Waifu-Not-Found / whoisyourwaifu',
  },
  {
    title: 'yet-another-file-converter',
    category: 'Local Browser Utility',
    description:
      'A file converter that runs fully locally inside the browser, with zero file uploads.',
    url: 'https://github.com/UnoxyRich/yet-another-file-converter',
    repoLabel: 'UnoxyRich / yet-another-file-converter',
  },
  {
    title: 'Port Forward Login',
    category: 'Authentication Proxy',
    description:
      'Mirror one local HTTP or HTTPS website behind username and password authentication with separate admin login and user management.',
    url: 'https://github.com/UnoxyRich/port-forward-login',
    repoLabel: 'UnoxyRich / port-forward-login',
  },
]
