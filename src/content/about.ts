export interface DossierEntry {
  label: string
  value: string
}

export interface Award {
  title: string
  zhTitle: string
  result: string
  date: string
  project?: string
  url?: string
}

export const aboutCopy = {
  lead: "Hi, I'm UnoxyRich. I loop tasks, build agentic companions, and ship cross-platform software people actually run.",
  emphasis:
    'Between hackathons, native apps, and After Effects / Premiere Pro motion edits, I care about tools that feel razor-sharp in real use.',
  closing:
    'I rotate daily across macOS, Windows, and Arch Linux ("i use arch btw"), prototype fast in public, and keep pushing projects from midnight hackathon builds into polished releases.',
  dossier: [
    {
      label: 'Craft',
      value: 'Full-stack cross-platform developer, Hackathon builder, and AE / PR motion editor',
    },
    {
      label: 'Reach & Metrics',
      value: '8M+ cross-platform video views, 10k+ followers (@metalpipe), 196 GitHub followers, 5.1B Codex lifetime tokens (45-day streak)',
    },
    {
      label: 'Systems',
      value: 'Daily rotation across macOS, Windows, and Arch Linux',
    },
    {
      label: 'Machines',
      value: 'Mac Studio M4 Max (128GB), ASUS TX5 Pro RTX 4070 (32GB), MacBook Neo (8GB), Raspberry Pi 5 (8GB)',
    },
  ] satisfies DossierEntry[],
  awards: [
    {
      title: 'AdventureX 2026 · miHoYo Track',
      zhTitle: '米哈游赛道一等奖',
      result: 'First Prize',
      date: '2026.07.25',
      project: 'ReHoYo',
      url: 'https://github.com/MihYux/ReHoYo',
    },
    {
      title: 'HackMIT China 2026',
      zhTitle: '最佳全场大奖 / 第一名',
      result: 'First Place',
      date: '2026.04.30',
      project: 'Lingo Stream',
      url: 'https://github.com/404-Waifu-Not-Found/HackMITChina2026',
    },
    {
      title: 'USACO',
      zhTitle: '美国计算机奥赛黄金组',
      result: 'Gold Division',
      date: '2026.03.01',
    },
  ] satisfies Award[],
}
