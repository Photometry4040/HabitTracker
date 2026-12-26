# ORCA 연속 개발 운영 절차 · v1.1

이 문서는 프로젝트 실행 계약이다. 실제 ORCA CLI/skill 버전에 맞춰 호출한다. CLI 명령이나 API·모델 ID를 임의로 가정하지 않는다.

## 시작 및 준비 확인

1. 프로젝트 Git root, main 및 문서 브랜치의 head, dirty state, 현재 작업을 확인한다. 로컬의 `orca-cli` 및 `orchestration` SKILL.md를 읽는다. 기존 경로 후보는 `$HOME/.agents/skills/{orca-cli,orchestration}/SKILL.md`이다.
2. `command -v orca`와 설치된 ORCA 도움말 및 skill 메타데이터를 확인한다. 설치 버전에서 지원함을 확인한 경우 skill 조회와 상태 JSON 출력을 사용한다. 이전 환경의 예시는 `orca skills get orchestration --full`, `orca status --json`이다. 호출 전 실제 help/skill과 대조한다.
3. Claude Code 총괄(Opus), Sonnet worker pool, Codex verifier, Antigravity design verifier의 연결과 모델을 검증한다. ORCA의 실제 readiness 신호를 사용하고 연결은 있지만 writable/ready가 아닌 세션은 작업 완료로 처리하지 않는다. 시작 프롬프트가 실제 전달되고 수신되었는지 확인한다.
4. 사용자의 로컬 ORCA 설치 및 이들 실행 환경은 문서 수정 시점에 실행 검증되지 않았다. skill이 없다면 기존 승인된 설치 경로 또는 사용자 제공 설치 방법을 확인한다. 무단 설치·임의 제3자 전송을 하지 않는다.

## 한 목표, 작업 DAG

PR 0 → PR 1 → PR 2 → PR 3 & PR 5 (권한/계약 확정 후 독립이면 병렬) → PR 4 (PR 3 뒤) → PR 6 (PR 4·5 뒤). PR 번호 순서가 기본이며 파일 충돌이나 계약 의존성이 있으면 순차 실행한다. 각 PR의 독립 하위 작업만 병렬화한다.

```mermaid
flowchart TD
  A[Claude Code 총괄] --> B[ORCA 작업 계약]
  B --> W[Sonnet 워커]
  W --> I[통합 후보 SHA]
  I --> C[Codex 기술 검증]
  I --> D[Antigravity 디자인 검증]
  C --> G{총괄 게이트}
  D --> G
  G -->|재작업| W
  G -->|통과| N[다음 의존 작업]
```

## 작업 계약 및 증거

ORCA의 실제 태스크 메타데이터 또는 저장소 증거 문서에 다음을 기록한다. 아래 YAML은 프로젝트 계약 서식으로 ORCA CLI 스키마를 의미하지 않는다.

```yaml
goal: Family Value PR0-PR6
task_id: PR-XX-TXX
role: SONNET_WORKER | CODEX_VERIFY | ANTIGRAVITY_DESIGN
model: <확인된 모델 ID>
depends_on: []
baseline_sha: <commit>
design_sha: <approved documentation commit>
candidate_head_sha: <review target if applicable>
branch: <assigned branch>
worktree: <local value>
scope: []
owned_files: []
requirements: []
acceptance: []
tests: []
status: TODO | READY | RUNNING | REVIEW | DONE | BLOCKED | FAILED
evidence: []
next: <action>
```

- 작업자는 고유 ID로 실행하므로 이미 실행 중인 워커를 재시작하거나 동일 변경을 중복 제출하지 않는다. 연결 장애나 timeout은 실제 상태·부분 결과·head를 대조한 후 안전한 재시도만 한다.
- PR별 증거는 `development/evidence/PR-xx.md` 또는 PR 본문에 모으고, 임시 실행 상세는 로컬 상태에 보존한다. 모델/토큰/시간 사용량과 검증 대기 사유까지 필요할 때 기록한다. 절대 개인 경로, 인증값 또는 실제 가족 데이터는 공개 PR에 포함하지 않는다.
- Codex는 통합 후보 단위로 묶어서 호출한다. 매 Sonnet 마이크로 커밋마다 호출하지 않는다. 위험도가 높은 권한·금액·마이그레이션 변경은 집중 검증한다. Antigravity는 UI 변경이 있는 후보마다 별도 평가한다.
- 후보가 변경되면 변경된 범위를 파악하고 이전 SHA의 검증을 그대로 승계하지 않는다. 필요한 검증을 다시 수행한다.

## 단계 진행

Sonnet 작업 결과 → 총괄 검사 및 통합 → 최신 head에서 기술·디자인 독립 게이트(적용 범위) → 재작업 또는 통과 → Draft PR/증거 → 다음 의존 작업. 게이트 FAIL/BLOCKED/NOT_RUN인 의존 작업은 완료로 표시하지 않는다. 가능한 독립 작업은 계속한다. 최종 승인된 제품 설계는 수정하지 않는다. 운영 배포나 비가역 작업은 기존 승인 범위를 따르며 실제 사용자 동의 및 지급은 별도 결정 사항이다.
