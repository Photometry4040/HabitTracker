# Family Value × HabitTracker

**개발 기준선: v0.13 · 2026-12-25 제품 기획 승인**

이 디렉터리는 승인된 가족 성장 프로젝트의 설계·프로토타입과 실행 계획을 보관한다. 현재 HabitTracker 앱의 기존 동작을 단계적으로 유지하면서 새 기능을 도입한다.

## 처음 읽을 파일

| 순서 | 파일 | 용도 |
| --- | --- | --- |
| 1 | [승인 및 기준선](APPROVAL_RECORD.md) | 승인 범위와 문서 우선순위 |
| 2 | [개발 핸드오프](development/DEVELOPMENT_HANDOFF.md) | PR 순서, 구현 경계, 의존성과 검증 |
| 3 | [통합 기획](Family_Value_Plan_v0.13.md) | P-05·P-06 및 기존 계획의 최신 정리 |
| 4 | [v0.13 HTML](prototypes/Family_Value_Review_v0.13.html) | 파일을 로컬 브라우저에서 여는 체험판 |
| 5 | [Codex 시작 프롬프트](development/CODEX_START.md) | 첫 구현 작업과 산출물 |
| 6 | [Claude Code 시작 프롬프트](development/CLAUDE_CODE_START.md) | 독립 검토와 후속 구현 |
| 7 | [협업 규칙](development/AGENT_PROTOCOL.md) | 브랜치, 작업 분담, 리뷰 및 기록 |
| 8 | [검증 안내](verification/README.md) | 재실행, 검증 범위, 남은 위험 |

- `specs/`에는 동결된 요구사항·설계·데이터 계약·TDD·UI 설계를 보관한다.
- `history/`에는 각 단계 상세 검토 자료와 초기 이관안이 있다.
- `prototypes/archive/`는 이전 단계의 재현을 위한 기록이다. 개발 기준은 v0.13 하나다.
- `MANIFEST.sha256`은 배포 또는 실행에 사용하는 파일이 변경됐는지 확인하는 용도다.

공개 저장소용 사본의 이름은 가상 이름이며, 원본 가족 식별 정보와 배경 사건은 제거했다. HTML 예시는 실제 로그인·외부 AI·송금과 연결되지 않는다. 이 디렉터리를 `public/` 아래로 옮기거나 운영 앱의 초기 데이터로 쓰지 않는다.
