// 轻量本体方案 · 10 轮方法论打磨 loop
// 依赖第一轮 workflow（lightweight-ontology-ad-plan）已产出 drafts/docs/ 下的 MD。
// 启动：Workflow({scriptPath: <本文件>, args: {agentDir, growthDir, docPath, stamp, outMd, outHtml, tmp, artDir, synthPath, logPath}})
export const meta = {
  name: 'ontology-plan-polish-10rounds',
  description: '用 10 个不同思维模型串行打磨轻量本体方案 MD（第一性原理→Femen/元认知），带证据锁定、防膨胀、冲突消解、事实再核查与前后对照打分，最后重建 HTML 与打磨日志',
  phases: [
    { title: 'Baseline', detail: '快照原稿 + 固定评分表打分' },
    { title: 'Lens', detail: '10 轮，每轮一个思维模型：先打分再就地改' },
    { title: 'Consolidate', detail: '消解 10 轮叠改的矛盾与重复，再做一轮 grep 事实再核查' },
    { title: 'Finalize', detail: '终评对照 + 重建自包含 HTML + 写打磨日志' },
  ],
}

const A = args
const MD = A.outMd, HTML = A.outHtml, ART = A.artDir, SYN = A.synthPath, STAMP = A.stamp
const SNAP = A.tmp + '/ontology-plan-pre-polish.md'
const LOG = A.logPath

const RUBRIC = `六维固定评分表（每维 0-10，总分 0-60，用于跨轮可比）：
1 clarity 结论清晰度（是否一页读完就知道该做什么、不该做什么）
2 evidence 证据强度（论断是否带可核对路径/数字，未证实是否显式标注）
3 executable 可执行颗粒度（第一周能否直接开工，验收能否判真假，工时是否可信）
4 structure 结构与可读性（结论先行、无重复、无空话、MECE）
5 antifragile 风险与防腐坏（谁维护、腐坏如何被机器发现、何时该停）
6 coverage 对用户四问的覆盖（从哪出发 / 必要性 / 价值 / 路线，外加「质的飞跃」与「他的理解哪里需要修正」）`

const PRE = `# 场景（不要重新调研，按此执行）
用户是跨境电商广告投放方向（Momcozy 母婴出海），已有两个仓库：
- \`${A.agentDir}\`（AD-Agent，知识治理：59 卡/313 QA/996节点·2039边图谱/CONFLICTS 裁决台账/口径字典/4 个 MCP 消费面）
- \`${A.growthDir}\`（AD-Growth v5.0.1，决策引擎：ad_growth/ 约 100 个 py 模块 2.25 万行、DuckDB、60 个 MCP 工具 6 toolset、三角色 RBAC、含 kb_bridge.py）
方法论文档（用户自己的理解底稿）：\`${A.docPath}\`
待打磨的方案终稿（本 loop 唯一可改的文档）：\`${MD}\`
第一轮已产出的起步工件目录（只读引用，不得改）：\`${ART}\`
第一轮综合方案原稿（只读参考）：\`${SYN}\`

# 全局硬约束（违反即本轮作废）
1. 只允许用 Edit/Write 修改 **\`${MD}\`** 这一个文件。两个仓库、工件目录、原稿一律只读。禁止任何 git 写操作、禁止调用付费外部 API。
2. 证据锁定：不得删除或改写已有的文件路径、模块名、工具名、表名、阈值数字、以及「未证实/待核实」标记。要纠正某条具体事实，必须先亲自进仓库 grep 核实，再改，并在返回里注明核实方式。
3. 不得新增没有来源支撑的断言。新增论断必须能指到仓库路径或工件文件。
4. 反谄媚、反注水：不许为了「有产出」而改。若本 lens 下文档已无实质问题，changes 返回空数组并在 note 里说明「本轮无需修改」。禁止用同义改写冒充修改。
5. 不许软化结论：不得把明确判断改成「视情况而定」。裁决等级、不建清单、kill criteria 必须保持可判定。
6. 中文，技术名词保留英文。`

const ROUND = {
  type: 'object',
  properties: {
    lens: { type: 'string' },
    score_clarity: { type: 'number' }, score_evidence: { type: 'number' }, score_executable: { type: 'number' },
    score_structure: { type: 'number' }, score_antifragile: { type: 'number' }, score_coverage: { type: 'number' },
    score_total: { type: 'number' },
    chars_before: { type: 'number' }, chars_after: { type: 'number' },
    changes: { type: 'array', maxItems: 14, items: { type: 'object', properties: {
      section: { type: 'string' }, what: { type: 'string' }, why: { type: 'string' },
      kind: { type: 'string', enum: ['新增', '修正', '删除', '重排', '量化'] } }, required: ['section', 'what', 'why', 'kind'] } },
    deletions: { type: 'array', items: { type: 'string' }, description: '本轮删掉的段落/句子及其无价值原因' },
    rejected: { type: 'array', items: { type: 'string' }, description: '本 lens 下发现但故意不改的点，附原因' },
    evidence_lock_ok: { type: 'boolean' },
    note: { type: 'string' },
  },
  required: ['lens', 'score_total', 'changes', 'evidence_lock_ok'],
}

const LENSES = [
  { key: 'first-principles', title: '第一性原理', brief: `拆掉所有「因为方法论 v3 这么说」「因为业界这么做」的隐含前提。逐条追问：这件事在「AI 要稳定按业务规则做投放决策」这个原始目标下，是否仍然必要？
本 lens 必须做的事：找出文档里所有借来的结论（profile 选型、SHACL/SKOS 该不该上、阶段划分），把每条重写成「不可再分的事实 + 由它推出的动作」；凡是只靠权威或类比支撑的段落，要么补上仓库证据，要么降级为「可选/暂不做」。
重点核查这一条：用户已有 996 节点图谱，这使方法论 v3 的「轻量 vs 重型」主轴在本场景是否已经不适用——文档必须正面说清，而不是沿用文档框架。` },
  { key: 'five-whys', title: '5 Whys / 根因分析', brief: `对文档主张要解决的每一类问题连问五层为什么，检查方案打的是根因还是症状。
本 lens 必须做的事：挑出 3–6 个「其实是症状」的改动（例如「统一术语」的根因可能是「没有唯一真相源的所有权」而不是「没有术语表」），给每条写出 Why 链与更靠根的替代动作；根因层若涉及组织而非技术，必须明写出来而不是偷偷技术化。
不许把根因分析写成一段议论——要落到具体章节的具体改动。` },
  { key: 'systems-leverage', title: '系统思考 + 杠杆点', brief: `把「语义资产」当存量、把「日常投放与知识摄入」当流量，画出反馈环，找杠杆点。
本 lens 必须做的事：(1) 显式写出至少两个环：一个增强环（语义越准→agent 越可用→越愿意维护→越准）、一个调节环或退化环（维护时间被投放需求挤占→注册表过期→agent 出错→人工兜底→更没时间）；(2) 指出文档现有方案作用在哪个杠杆层级（参数级/结构级/规则级/范式级），把低杠杆动作标为低优先；(3) 若文档没有延迟与副作用的说明（改口径的传播延迟、60 工具同步延迟），补上具体天数估计并标注为推断。
架构图（若有）必须能与这套存量/流对应上，否则改成能对应。` },
  { key: 'pre-mortem-redteam', title: 'Pre-mortem + 红队（系统失败 arena）', brief: `假设 6 个月后这套方案彻底失败了。你的任务是给出可操作的失败因果链，并把防线写回文档。
本 lens 必须做的事：构造 5–8 条**具体**死因（不要「维护跟不上」这类抽象话，要「第 3 周新增一个品牌后，注册表里 XX 字段没有币种约束，economics.py 的兜底把它当 RMB 算，导致 ROAS 虚高，团队回退到各自硬编码」这种可复演的链条），每条必须引用文档里真实存在的改动或文件名；对每条给出防线，并检查防线本身是否可被机器检测；最后审 kill criteria：现有停止信号是否真能在损失扩大前触发，若不能就改写得更早、更硬。
同时攻击文档作者立场：删掉把「建本体」当目的而非手段的话术。` },
  { key: 'critical-thinking', title: '批判性思维工具包（论点拆解 + 逻辑谬误）', brief: `用「拆论点—找隐含前提—查证据类型—扫谬误」的流程过一遍全文。
本 lens 必须做的事：全文扫这几类问题并逐条处置：(a) 未经核实的事实句（改标「未证实」或进仓库核实后改正）；(b) 权威/类比谬误（「Palantir 也这么做」当作必要性证据）；(c) 不可证伪的验收（「提升一致性」——改成可判定形式）；(d) 偷换概念（「图谱」「本体」「语义层」「指标口径」是否全文同义混用——若有，加术语锚点或统一用词，但不得改变已有路径/字段名）；(e) 数字来源不明（每个数字要么给出处要么删）。
返回 false_claims 字段：把处置过的原句列出来。` },
  { key: 'bayes-decision', title: '贝叶斯更新 + 决策矩阵', brief: `把文档里的判断从定性改成带先验、带区间、带取值路径。
本 lens 必须做的事：(1) 对「必要性/收益/成本」的关键判断，给出可更新形式：当前先验、什么样的观测能把后验推到哪里、这个观测在 AD-Agent/AD-Growth 里具体怎么取（哪张表、哪个测试集、多少条样本、谁跑）；(2) 把路线 A/B/C（最小注册表 / 标准栈虚拟图谱 / Agent 原生契约）做成一张打分表，维度与权重显式写出、可复算，且明确哪几维是你自己给的权重（标 [推断]）；(3) 把文档中所有「显著/大幅提升」改成量纲明确的区间或删掉；(4) 若文档已有 A/B 设计，检查样本量与成功判据是否真的能区分差异——不能区分就把判据改硬。` },
  { key: 'mece-pyramid', title: 'MECE + 金字塔原理', brief: `只动结构与表达，不动事实。
本 lens 必须做的事：(1) 每节首句必须是结论，不能是背景；(2) 检查同级要点是否互斥穷尽，重叠的合并、遗漏的补、伪遗漏的不要为了「完整」硬造；(3) 删除所有过渡段、复述段、对上文无害的总结；(4) 长表格/清单若跨节重复，保留一处引用它处；(5) 章节顺序是否符合读者决策顺序（先结论→证据→怎么做→什么时候停）。
净字数目标 ≤ +3%（结构轮应当主要靠删与重排拿分）。不得改变任何数字、路径、字段名。` },
  { key: 'occam-antifragile', title: '奥卡姆剃刀 + 反脆弱', brief: `删掉一切为「以后可能用到」准备的灵活性与配置面。
本 lens 必须做的事：(1) 逐个质询新增的概念/层级/工具/字段：删掉它方案还成立吗？成立就删（列出被删项）；(2) 检查是否用两套机制做同一件事（例如既建注册表又留一份手工同步的字典），合并成一套；(3) 反脆弱：假设第一轮调研的某条关键结论是错的（挑最承重的两条），文档现有设计能否不出事地回退？为每条不可回退的改动补一个低成本退路口；(4) 明确写出「这一步先不做、等出现什么信号再做」。
净字数必须为负（目标 −3% 以上）。` },
  { key: 'opportunity-8020', title: '机会成本 + 二八法则', brief: `把路线从「都对」压成「先做哪三件」。
本 lens 必须做的事：(1) 指出文档里哪 20% 动作产生 80% 可观察收益，给出为什么（对应到具体收益指标）；(2) 机会成本：做这套方案期间**必然**牺牲的现有工作是什么（60 工具的日常迭代、知识摄入管线、其他项目复用），显式写进文档，不许假装并行无损；(3) 重排阶段顺序，使每一阶段结束时都能独立验收并单独收益（避免「全做完才见效」）；(4) 给出「如果只有 1 周 / 只有 3 人天」的降级版本方案。` },
  { key: 'metacognition-feynman', title: '元认知 + Feynman（终读校准）', brief: `最后以两个外部读者身份通读全文并就地修。
读者一：**不懂本体论的投放负责人**——通读标记所有需要外部知识才能懂的词与跳跃的推理（就地改写或加一句最小解释，禁止加成长段落）。
读者二：**用户本人**——文档是否诚实回答了他自谦的那句「我不知道理解对不对」：他的理解哪里对、哪里需要修正，必须有一节直接点名，不能埋在附录。
同时做元认知收尾：列出本方案相对第一轮调研结论改了什么判断、为什么（若有），以及当前最薄弱、最该先被真实数据打掉的两个假设。` },
]

phase('Baseline')
const baseline = await agent(`${PRE}

# 你的任务：快照原稿 + 打基线分
1. 用 Read 读 \`${MD}\`（先确认它存在，例如 \`test -f\`）。若不存在，直接返回 {error: "MD 不存在"}，不要做任何其他事。
2. 把 \`${MD}\` **完整原样**复制到 \`${SNAP}\`（用 Bash 的 cp，不要用 Write 重写内容）。
3. 用 \`wc -m\` 取字符数。
4. 按评分表打分（只打分，**不许修改任何文件**，包括 \`${MD}\`）：
${RUBRIC}
打分要求：严格，别给面子；每个维度的分数附一句依据（引用文档原文片段）。`,
  { label: 'baseline:快照与基线分', phase: 'Baseline', agentType: 'general-purpose', effort: 'high',
    schema: { type: 'object', properties: {
      error: { type: 'string' }, exists: { type: 'boolean' }, chars: { type: 'number' },
      score_clarity: { type: 'number' }, score_evidence: { type: 'number' }, score_executable: { type: 'number' },
      score_structure: { type: 'number' }, score_antifragile: { type: 'number' }, score_coverage: { type: 'number' },
      score_total: { type: 'number' }, rationales: { type: 'array', items: { type: 'string' } } },
      required: ['exists', 'score_total'] } })

if (!baseline || baseline.error || !baseline.exists) {
  log(`基线阶段失败：${(baseline && baseline.error) || '原稿不存在'}——请先确认第一轮 workflow 已产出 MD。`)
  return { status: 'aborted', reason: (baseline && baseline.error) || 'MD 不存在', baseline: baseline || null }
}
log(`基线分 ${baseline.score_total}/60，原稿 ${baseline.chars} 字，已快照到 ${SNAP}`)

const rounds = []
phase('Lens')

for (let i = 0; i < LENSES.length; i++) {
  const L = LENSES[i]
  const prev = rounds[rounds.length - 1]
  const cap = L.key === 'first-principles' || L.key === 'bayes-decision' ? '+15%'
    : (L.key === 'occam-antifragile' || L.key === 'opportunity-8020') ? '必须净减少（≥ −3%）'
    : (L.key === 'mece-pyramid') ? '≤ +3%' : '+8%'
  const r = await agent(`${PRE}

# 固定评分表（本轮打分用，必须与其他轮可比）
${RUBRIC}

# 前序轮次摘要（已改过的内容不要重复改）
${rounds.length ? rounds.map(x => `- [${x.lens}] 分 ${x.score_total} 字数 ${x.chars_before}→${x.chars_after} 主要改动: ${(x.changes || []).slice(0, 3).map(c => c.what).join(' / ') || '无'}；故意不改: ${(x.rejected || []).slice(0, 2).join(' / ') || '无'}`).join('\n') : '（本轮是第一轮）'}

# 本轮 lens：${L.title}（第 ${i + 1}/10 轮）
${L.brief}

# 执行流程（严格按序）
1. Read \`${MD}\` 全文，跑 \`wc -m ${MD}\` 记 chars_before。
2. 先按本 lens 给当前文档打六维分（**打分在动手之前**，score_total 为六维和）。
3. 按本 lens 就地修改 \`${MD}\`（用 Edit，逐处改；保持 YAML frontmatter，把 updated 字段改为 ${STAMP}，不要动其他元信息字段）。字数上限：${cap}。
4. 再跑 \`wc -m ${MD}\` 记 chars_after。
5. 若本 lens 无实质可改，返回空 changes 数组——这是合格结果，不是失职。

返回时 changes 每项写清「改哪节 / 改成什么 / 为什么」；deletions 列出真删掉的无价值内容；rejected 列出发现了但故意不改的点与原因。evidence_lock_ok 必须为 true，若你不得不违反证据锁定，在 note 里说明。`,
    { label: `R${i + 1}:${L.key}`, phase: 'Lens', agentType: 'general-purpose', effort: 'high', schema: { ...ROUND, properties: { ...ROUND.properties, lens: { type: 'string' } } } })
  if (!r) { log(`R${i + 1} ${L.title} 未返回，跳过`); rounds.push({ lens: L.title, skipped: true }); continue }
  rounds.push({ ...r, idx: i + 1 })
  log(`R${i + 1} ${L.title}: 分 ${r.score_total}/60，字数 ${r.chars_before}→${r.chars_after}，改 ${((r.changes || []).length)} 处`)
}

const ROUNDS_TXT = rounds.map(x => `### R${x.idx} ${x.lens}（分 ${x.score_total}，字数 ${x.chars_before}→${x.chars_after}）
改动: ${(x.changes || []).map(c => `[${c.kind}] ${c.section}: ${c.what}（${c.why}）`).join('\n') || '无'}
删除: ${(x.deletions || []).join(' ;; ') || '无'}
故意不改: ${(x.rejected || []).join(' ;; ') || '无'}`).join('\n\n')

phase('Consolidate')
const cons = await agent(`${PRE}

# 10 轮打磨的全部改动记录
${ROUNDS_TXT}

基线分（打磨前）: ${baseline.score_total}/60（${baseline.rations ? baseline.rations.join(' | ') : ''}）

# 你的任务：冲突消解与收敛（只改 \`${MD}\`）
10 个不同 lens 串行改过的文档最容易坏在：轮间互相矛盾、同一件事在多处说法不同、为凑 lens 硬加的分节、被删了上文却留着引用、字数膨胀、结论被越改越含糊。
逐条处理：
1. 通读 \`${MD}\`，找出**跨轮引入的矛盾与重复**（尤其：阶段顺序/工时数字/术语定义/裁决等级/不建清单/Kill criteria 是否被某轮改过而与别处不一致），统一成一个说法；若两个说法都有证据，保留证据更强的并在脚注记另一说。
2. 删掉为某个 lens 硬造的段落（留下内容，不留框架名），修掉悬空引用与小节编号。
3. 结构收敛：确认每节首句仍是结论、无重复表格；把被改长的解释性段落压回一句。
4. 证据锁定复核：确认所有路径/工具名/阈值/未证实标记仍然在位（用 grep 抽查 8 处）。
5. 字数控制：若相对基线（${baseline.chars} 字）净增超过 12%，必须靠删与压缩把它拉回 12% 以内，并说明删了什么。
返回：处理掉的矛盾清单、压缩量、最终字数、证据锁定抽查结果。`,
  { label: 'consolidate:冲突消解', phase: 'Consolidate', agentType: 'general-purpose', effort: 'high',
    schema: { type: 'object', properties: {
      conflicts_fixed: { type: 'array', items: { type: 'string' } }, duplicates_removed: { type: 'array', items: { type: 'string' } },
      chars_final: { type: 'number' }, vs_baseline_pct: { type: 'number' },
      evidence_check: { type: 'array', items: { type: 'string' } }, still_bad: { type: 'array', items: { type: 'string' } } },
      required: ['conflicts_fixed', 'chars_final'] } })

const reverify = await agent(`${PRE}

# 目标文件（只改 \`${MD}\`）
# 你的任务：打磨期引入断言的事实再核查
10 轮加了一个新事实就可能多一处幻觉。请只核查**打磨轮新增或改写过的、含具体断言的句子**（改动记录见下），每条进 \`${A.agentDir}\` 与 \`${A.growthDir}\` 实际 grep/Read 验证：路径是否存在、模块与函数名是否真叫这个、阈值数字是否真的是这个、依赖是否真在 requirements.txt / pyproject.toml / uv.lock 里、工具数量与 toolset 名称是否对得上。
- 错的就地改正（给核实方式，如 \`grep -rn\` 结果）；无法核实的降级为「未证实」并写清需要谁确认什么。
- 不要为了显得干活而改正确内容。

改动记录：
${ROUNDS_TXT}

返回：核查条数、改正清单（原句→新句→证据）、确认正确条数、仍存疑条数。`,
  { label: 'reverify:事实再核查', phase: 'Consolidate', agentType: 'general-purpose', effort: 'high',
    schema: { type: 'object', properties: {
      checked: { type: 'number' }, fixed: { type: 'array', items: { type: 'string' } },
      confirmed_ok: { type: 'number' }, still_doubtful: { type: 'array', items: { type: 'string' } } },
      required: ['checked', 'fixed'] } })

phase('Finalize')
const finalJudge = await agent(`${PRE}

# 你的任务：终评——这 10 轮到底有没有把文档改好
两份文件都在磁盘上：打磨前快照 \`${SNAP}\`，打磨后终稿 \`${MD}\`。两份都要 Read 全文。
1. 用与基线**完全相同**的六维评分表给终稿打分：
${RUBRIC}
2. 逐维给出「基线 ${baseline.score_clarity}/${baseline.score_evidence}/${baseline.score_executable}/${baseline.score_structure}/${baseline.score_antifragile}/${baseline.score_coverage}（总 ${baseline.score_total}）→ 终稿各维分数（总 X）」并判定每维是变好/持平/变差。
3. 找出**回退**：打磨过程中被改坏、改没了、或从可判定改成含糊的内容（这点最重要，宁可报出真回退也不要给好评）。
4. 给出「终稿仍然没解决的最重要三个问题」。
5. 结论必须是三选一：明显变好 / 略有变好 / 得不偿失。
只读，不许改任何文件。`,
  { label: 'final-judge:前后对照', phase: 'Finalize', agentType: 'general-purpose', effort: 'high',
    schema: { type: 'object', properties: {
      final_clarity: { type: 'number' }, final_evidence: { type: 'number' }, final_executable: { type: 'number' },
      final_structure: { type: 'number' }, final_antifragile: { type: 'number' }, final_coverage: { type: 'number' },
      final_total: { type: 'number' }, per_dim: { type: 'array', items: { type: 'string' } },
      regressions: { type: 'array', items: { type: 'string' } }, unresolved_top3: { type: 'array', items: { type: 'string' } },
      verdict: { type: 'string', enum: ['明显变好', '略有变好', '得不偿失'] } },
      required: ['final_total', 'verdict', 'regressions'] } })

const done = (await parallel([
  () => agent(`${PRE}

# 你的任务：用打磨后的终稿重建 HTML
覆盖写 \`${A.outHtml}\`（先用 Read 读一次这个已存在的 HTML 以满足覆盖要求，再用 Write 全量替换）。内容源只有 \`${MD}\`（终稿），不得新增未证实事实。
硬性要求：
1. 单个 .html，零外部依赖（无 CDN、无外链字体、无网络请求），样式内联；少量 vanilla JS 仅做目录高亮/折叠，无 JS 也必须完整可读。
2. 中文排版优先：正文 max-width ~72ch、合理行高、表格带边框与斑马纹、代码块等宽可横向滚动、[事实]/[推断]/[推测]/未证实 用不同视觉标记区分。
3. 顶部摘要卡：裁决等级、路线主干、第一周动作、总工时、不建清单、Kill criteria。
4. 一张内联 SVG 架构图（非图片链接）：两仓库 + 语义注册表/校验层 + MCP 消费面，节点用终稿里真实出现的模块名。
5. 锚点目录可跳转；@media print 友好（去导航、表格不断页）；prefers-color-scheme 深浅色适配，默认 light。
6. 忠实转换终稿的每个章节/表格/代码片段/附录证据索引，不得美化或删「未证实」标注。
返回 path、字数、svg 节点数、与 MD 不一致之处。`,
    { label: 'html:重建HTML版', phase: 'Finalize', agentType: 'general-purpose', effort: 'high',
      schema: { type: 'object', properties: { path: { type: 'string' }, chars: { type: 'number' }, svg_nodes: { type: 'number' }, mismatches: { type: 'array', items: { type: 'string' } } }, required: ['path'] } }),
  () => agent(`${PRE}

# 你的任务：写打磨日志（只写 \`${LOG}\` 这一个新文件）
用 Write 创建打磨日志，含 YAML frontmatter（title / doc_type: analysis / module: ontology / topic: ad-lightweight-polish-log / status: draft / created: ${STAMP} / updated: ${STAMP} / owner: self / source: human+ai）。
内容：
1. 基线分与终评分对照表（六维逐维，标出变好/持平/变差）：基线 ${baseline.score_total}/60，终评 ${finalJudge ? finalJudge.final_total : '未返回'}/60，判定 ${finalJudge ? finalJudge.verdict : '—'}。
2. 逐轮记录（10 轮）：lens、本轮打分、字数变化、采纳的改动、故意不改的点。数据取自下面记录。
3. 冲突消解与事实再核查处理了什么（含改正清单与仍存疑项）。
4. 回退清单与「仍未解决的前三名问题」。
5. 一段「哪些 lens 最有效/最没用」的判断，以及下次同类打磨的建议（要具体，不要客套）。

改动记录：
${ROUNDS_TXT}

冲突消解: ${JSON.stringify(cons || {})}
事实再核查: ${JSON.stringify(reverify || {})}
终评: ${JSON.stringify(finalJudge || {})}
基线理由: ${JSON.stringify(baseline.rations || [])}`,
    { label: 'log:打磨日志', phase: 'Finalize', agentType: 'general-purpose', effort: 'high' }),
])).filter(Boolean)

return {
  status: 'done',
  baseline_total: baseline.score_total,
  final_total: finalJudge ? finalJudge.final_total : null,
  verdict: finalJudge ? finalJudge.verdict : '终评未返回',
  per_round: rounds.map(x => ({ idx: x.idx, lens: x.lens, score: x.score_total, chars: `${x.chars_before}->${x.chars_after}`, changes: (x.changes || []).length })),
  regressions: finalJudge ? finalJudge.regressions : [],
  unresolved_top3: finalJudge ? finalJudge.unresolved_top3 : [],
  conflicts_fixed: cons ? cons.conflicts_fixed : [],
  reverify_fixed: reverify ? reverify.fixed : [],
  still_doubtful: reverify ? reverify.still_doubtful : [],
  chars: { baseline: baseline.chars, final: cons ? cons.chars_final : null },
  out_md: MD, out_html: done.length ? (done[0].path || HTML) : HTML, out_log: LOG, snapshot: SNAP,
}
