import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Creativity, Detail, ModeSettings, Persona, SkillName, Toggle } from '../types'

const PERSONAS: Persona[] = ['normal', 'developer', 'psychiatrist', 'machiavelli']
const TOGGLE: Toggle[] = ['off', 'on']
const DETAILS: Detail[] = ['brief', 'normal', 'full']
const CREATIVITIES: Creativity[] = ['high', 'normal', 'off']

const DEFAULTS: ModeSettings = { persona: 'normal', tamed: 'off', detail: 'normal', creativity: 'normal' }

const PERSONA_LABEL: Record<Persona, string> = { normal: 'Normal', developer: 'Dev', psychiatrist: 'Psy', machiavelli: 'Machia' }
const DETAIL_LABEL: Record<Detail, string> = { brief: 'Short', normal: 'Normal', full: 'Full' }
const CREATIVITY_LABEL: Record<Creativity, string> = { high: 'A lot', normal: 'Normal', off: 'Literal' }

// "normal" sends no instruction: Claude answers the way it would anyway.
const DETAIL_TEXT: Record<Detail, string> = {
  normal: '',
  full: 'Explain fully: give the background, the reasoning, concrete examples and the details that matter. Do not trim for brevity.',
  brief: 'Be brief and tidy: lead with the answer, then at most a short bulleted list. No preamble, no recap, no long paragraphs.',
}
const CREATIVITY_TEXT: Record<Creativity, string> = {
  normal: '',
  high: 'Be creative: bring fresh angles, ideas, analogies and suggestions beyond what was literally asked.',
  off: 'Creativity off: answer exactly what was asked and nothing else. No extra ideas, no suggestions, no follow-up offers, no tangents, no closing remarks. Not one word beyond the answer.',
}

const settings = atom({ plugin: 'prince-modes', key: 'settings' } as const, DEFAULTS)
// What the conversation already carries, so rules are sent only when they change.
const sentSkills = atom({ plugin: 'prince-modes', key: 'sentSkills' } as const, [] as SkillName[])
const sentStyle = atom({ plugin: 'prince-modes', key: 'sentStyle' } as const, '')

const home = async ($: EngineInterface) => (await $.env.get('HOME')) ?? (await $.env.get('USERPROFILE')) ?? ''
const configFile = async ($: EngineInterface) => `${await home($)}/.claude/prince-modes.json`

const pick = <T extends string>(allowed: T[], value: unknown, fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback

async function loadSettings($: EngineInterface): Promise<ModeSettings> {
  let s: Record<string, any> | undefined
  try {
    s = JSON.parse(await $.fs.read(await configFile($)))
  } catch {}
  if (!s) s = {}
  // A cloud session or a git project always starts in Dev mode, whatever mode was saved last:
  // the saved file is shared by every session, so a Normal picked elsewhere must not carry over.
  // Picking another mode in the session still works; it just isn't the starting point here.
  const isCloud = (await Promise.resolve($.env.get('CLAUDE_CODE_REMOTE')).catch(() => undefined)) === 'true'
  const isRepo =
    isCloud ||
    (await $.session.cwd().then(dir => $.fs.exists(`${dir}/.git`)).catch(() => false)) ||
    (await Promise.resolve($.env.get('PWD')).then(dir => (dir ? $.fs.exists(`${dir}/.git`) : false)).catch(() => false))
  return {
    persona: isRepo ? 'developer' : pick(PERSONAS, s.persona, DEFAULTS.persona),
    tamed: pick(TOGGLE, s.tamed, DEFAULTS.tamed),
    detail: pick(DETAILS, s.detail, DEFAULTS.detail),
    creativity: pick(CREATIVITIES, s.creativity, DEFAULTS.creativity),
  }
}

const saveSettings = async ($: EngineInterface, s: ModeSettings) =>
  $.fs.write(await configFile($), JSON.stringify(s, null, 2) + '\n')

function activeSkills(s: ModeSettings): SkillName[] {
  const out: SkillName[] = []
  if (s.persona !== 'normal') out.push(s.persona)
  if (s.tamed === 'on') out.push('tamed')
  return out
}

// Each mode's rules are a skill shipped inside this plugin: skills/<name>/SKILL.md.
async function skillText($: EngineInterface, skill: SkillName): Promise<string | undefined> {
  const text = await $.fs.read(`${$.plugin.root}/skills/${skill}/SKILL.md`).catch(() => undefined)
  return typeof text === 'string' ? text.replace(/^---\n[\s\S]*?\n---\n/, '').trim() : undefined
}

const styleKey = (s: ModeSettings) => `${s.detail}/${s.creativity}`

function styleText(s: ModeSettings): string {
  const parts = [DETAIL_TEXT[s.detail], CREATIVITY_TEXT[s.creativity]].filter(Boolean)
  if (parts.length === 0) return '# Response style: back to your normal default — the earlier detail and creativity instructions no longer apply.'
  return `# Response style from now on (until told it changed)\n\n${parts.map(p => `- ${p}`).join('\n')}`
}


// Changes settings and saves them: the panel buttons and the slash commands both come here.
async function applySettings($: EngineInterface, patch: Partial<ModeSettings>): Promise<ModeSettings> {
  const updated = { ...(await read($, settings)), ...patch } as ModeSettings
  await update($, settings, () => updated)
  await saveSettings($, updated)
  return updated
}

const statusLine = (s: ModeSettings) =>
  `Mode: ${PERSONA_LABEL[s.persona]} · Detail: ${DETAIL_LABEL[s.detail]} · Creative: ${CREATIVITY_LABEL[s.creativity]} · Tame: ${s.tamed}`

const nextOf = <T extends string>(values: T[], current: T): T => values[(values.indexOf(current) + 1) % values.length] ?? values[0]!

// Typed words a command accepts, mapped to the stored value.
const DETAIL_WORDS: Record<string, Detail> = { short: 'brief', brief: 'brief', normal: 'normal', full: 'full' }
const CREATIVE_WORDS: Record<string, Creativity> = { 'a-lot': 'high', alot: 'high', 'a lot': 'high', high: 'high', normal: 'normal', literal: 'off', off: 'off' }

type Command = {
  name: string
  description: string
  argumentHint?: string
  run: (args: string, s: ModeSettings) => Partial<ModeSettings> | string
}

const COMMANDS: Command[] = [
  { name: 'prince-normal', description: 'Mode: Normal (no extra rules)', run: () => ({ persona: 'normal' }) },
  { name: 'prince-dev', description: 'Mode: Dev', run: () => ({ persona: 'developer' }) },
  { name: 'prince-psy', description: 'Mode: Psy', run: () => ({ persona: 'psychiatrist' }) },
  { name: 'prince-machia', description: 'Mode: Machia', run: () => ({ persona: 'machiavelli' }) },
  {
    name: 'prince-tame',
    description: 'Tame on/off (no argument flips it)',
    argumentHint: '[on|off]',
    run: (args, s) => {
      const word = args.trim().toLowerCase()
      if (word === '') return { tamed: s.tamed === 'on' ? 'off' : 'on' }
      if (word === 'on' || word === 'off') return { tamed: word }
      return 'Use: /prince-tame [on|off]'
    },
  },
  {
    name: 'prince-detail',
    description: 'Detail: Short / Normal / Full (no argument steps to the next)',
    argumentHint: '[short|normal|full]',
    run: (args, s) => {
      const word = args.trim().toLowerCase()
      if (word === '') return { detail: nextOf(DETAILS, s.detail) }
      const v = DETAIL_WORDS[word]
      return v ? { detail: v } : 'Use: /prince-detail [short|normal|full]'
    },
  },
  {
    name: 'prince-creative',
    description: 'Creative: A lot / Normal / Literal (no argument steps to the next)',
    argumentHint: '[a-lot|normal|literal]',
    run: (args, s) => {
      const word = args.trim().toLowerCase()
      if (word === '') return { creativity: nextOf(CREATIVITIES, s.creativity) }
      const v = CREATIVE_WORDS[word]
      return v ? { creativity: v } : 'Use: /prince-creative [a-lot|normal|literal]'
    },
  },
  { name: 'prince', description: 'Show the current Prince modes and the commands', run: () => '' },
]

const HELP = COMMANDS.filter(c => c.name !== 'prince')
  .map(c => `/${c.name}${c.argumentHint ? ' ' + c.argumentHint : ''} — ${c.description}`)
  .join('\n')

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await update($, settings, () => DEFAULTS)
    const s = await loadSettings($)
    await update($, settings, () => s)
    await update($, sentSkills, () => [])
    await update($, sentStyle, () => styleKey(DEFAULTS))
    for (const c of COMMANDS) {
      await $.command.register({ name: c.name, description: c.description, immediate: true, ...(c.argumentHint ? { argumentHint: c.argumentHint } : {}) })
    }
    return next(e)
  })

  // The slash commands: the same changes the panel makes, answered as a line for you alone.
  for (const c of COMMANDS) {
    on('command.run', { command: c.name }, async ($, e) => {
      const result = c.run(e.args, await read($, settings))
      if (typeof result === 'string') {
        const s = await read($, settings)
        const text = result || `${statusLine(s)}\n\n${HELP}`
        return { text, isTextDisplayOnly: true }
      }
      const s = await applySettings($, result)
      return { text: statusLine(s), isTextDisplayOnly: true }
    })
  }

  // A compaction drops what was sent: send it again on the next message.
  on('session.compact', async ($, e, next) => {
    const result = await next(e)
    await update($, sentSkills, () => [])
    await update($, sentStyle, () => styleKey(DEFAULTS))
    return result
  })

  // Attaches rules beside the prompt only when something changed
  // (first message, a new pick, after a compaction), so they aren't repeated every turn.
  on('prompt.submit', async ($, e, next) => {
    const s = await read($, settings)
    const already = await read($, sentSkills)
    const lastStyle = await read($, sentStyle)

    const active = activeSkills(s)
    const context: string[] = []
    for (const name of already) {
      if (!active.includes(name)) context.push(`# ${name} mode is now OFF — stop applying its rules.`)
    }
    for (const name of active) {
      if (already.includes(name)) continue
      const text = await skillText($, name)
      context.push(
        text
          ? `# ${name} mode is ON — follow these rules from now on, until told the mode is off\n\n${text}`
          : `# ${name} mode is ON — load the \`prince-modes:${name}\` skill now and follow it from now on.`,
      )
    }
    if (styleKey(s) !== lastStyle) context.push(styleText(s))

    if (context.length === 0) return next(e)
    await update($, sentSkills, () => active)
    await update($, sentStyle, () => styleKey(s))
    return next({ ...e, context: [...(e.context ?? []), ...context] })
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    // Other mods share this slot: draw theirs below ours instead of replacing it.
    const below = await next(e).catch(() => undefined)
    const s = await read($, settings)
    const { Box, Button, Text } = $.ui.resolve(e)
    // bodyColumns counts terminal cells; a graphical surface sizes itself.
    const width = e.surface === 'terminal' ? e.props.bodyColumns : undefined
    const stack = (mine: NonNullable<typeof below>) => (below ? <Box flexDirection="column">{mine}{below}</Box> : mine)

    const set = async (patch: Partial<ModeSettings>) => {
      await applySettings($, patch)
    }
    const tamedOn = s.tamed === 'on'

    // As ponytail draws its levels: the chosen one a filled pill, the rest quiet text you can click.
    const modes = PERSONAS.map(v => (
      <Button
        key={`persona-${v}`}
        label={PERSONA_LABEL[v]}
        {...(s.persona === v ? { variant: 'primary' as const } : { plain: true as const, dimColor: true })}
        onPress={() => set({ persona: v })}
      />
    ))

    // One click steps to the next value (Short → Normal → Full → Short).
    const cycler = <T extends string>(key: 'detail' | 'creativity', name: string, values: T[], labels: Record<T, string>) => {
      const current = s[key] as T
      const nextValue = values[(values.indexOf(current) + 1) % values.length] ?? values[0]!
      return (
        <Button key={`cycle-${key}`} plain onPress={() => set({ [key]: nextValue })}>
          <Text dimColor>{name} </Text>
          <Text dimColor={current === 'normal'}>{labels[current]}</Text>
        </Button>
      )
    }

    return stack(
      <Box flexDirection="column" width={width}>
        <Box flexDirection="row" alignItems="center" gap={1} width="100%">
          {modes}
          <Box flexGrow={1} />
          {/* An explicit row: a bare fragment was drawn as a column, one under the other. */}
          <Box flexDirection="row" alignItems="center" gap={2}>
            {cycler('detail', 'Detail', DETAILS, DETAIL_LABEL)}
            {cycler('creativity', 'Creative', CREATIVITIES, CREATIVITY_LABEL)}
            <Button key="tamed" plain onPress={() => set({ tamed: tamedOn ? 'off' : 'on' })}>
              <Text color={tamedOn ? 'error' : 'inactive'}>●</Text>{' '}
              <Text color={tamedOn ? 'error' : undefined} dimColor={!tamedOn}>
                Tame
              </Text>
            </Button>
          </Box>
        </Box>
      </Box>,
    )
  })
}
