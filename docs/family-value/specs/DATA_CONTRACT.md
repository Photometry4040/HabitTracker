---
title: Family Value — Data Contract
version: 1.0.0
date: 2026-12-25
status: 기획 승인 · Phase 1.1 기술 기준선
approved_at: 2026-12-25
baseline: INTENT v1.0.0 / FAMILY_CONSTITUTION v1.0.0 / PRD v1.0.0 / SDD v1.0.0
---

# Family Value — DATA CONTRACT

## 0. 범위와 규약

본 파일은 논리 데이터 스키마, 원장 기입 규칙, 상태와 명령 API, 오류 및 정합성 계약을 제공한다. DDL/migration 실행을 완료한 것이 아니다. 후속 구현은 PostgreSQL 제약·트랜잭션 함수·RLS와 테스트로 변환한다.

2026-12-25 기획자가 PRD·SDD·DATA_CONTRACT를 승인했다. 본 데이터 계약은 v1.0 기술 기준선이며 형식·상태·불변식 변경은 영향 분석과 재승인을 거친다. 실제 가족 시행 동의 및 구현 검증은 별도다. 용돈 및 생활지원, 성장 VP, 교환 FC, FC 준비금 KRW는 별도 저장한다.

### 표기

- PK: 기본키, FK: 외래키, UQ: 유일 제약, NN: 필수, CK: 검증 제약.
- UUID: opaque 식별자. 모든 가족별 레코드에 family_id와 같은 가족 FK를 사용.
- bigint: 정수 저장. FC/VP/KRW에 소수점·부동소수점 사용 금지. 외부 API 값은 안전한 JavaScript 정수 범위 내 정수만 수용한다. V1 제한: FC 요청 1~300, VP 및 KRW 금액은 0~1,000,000,000, 각 API별 별도 검증. 준비금 및 지원 비용 기록은 인가된 범위 내 정수 KRW로 처리. 원장 누계는 bigint로 저장하며 API 안전 범위 초과 시 명시적 오류/문자열 형식 버전 필요.
- timestamp: timestamptz UTC 저장, 월은 Asia/Seoul 달력의 YYYY-MM, 날짜는 YYYY-MM-DD. 결제 요청의 실제 지급일은 KST 날짜로 추가 기록.
- 모든 상태 변경은 서버가 생성한 시간과 actor 기준. client_time은 참고값만 사용한다.
- 모든 가족 소유 PK 테이블에 UQ(family_id,id), 가족 참조 FK는 (family_id, reference_id) 형태로 구성. 인증 사용자는 서버 세션에서 구성원으로 매핑.
- 접두사 enum 및 API 경로는 v1 논리 계약이며 엔진 구현 이름만 무승인 변경하지 않는다.

## 1. 승인 정책 데이터

| 필드 | 타입 | v1 값 |
|---|---|---:|
| fc_to_krw | bigint | 100 |
| monthly_mint_fc_limit | bigint | 300 |
| monthly_funding_krw_limit | bigint | 30000 |
| monthly_child_payout_fc_limit | bigint | 100 |
| monthly_family_payout_fc_limit | bigint | 300 |
| trial_grant_fc | bigint | 30 (시범 배정 제안) |
| timezone | text | Asia/Seoul |
| allow_parent_cashout | boolean | false |
| allow_vp_conversion | boolean | false |
| allow_external_transfer | boolean | false |

FC의 환산율은 초기 버전에서 고정. 기존 잔액에 다른 비율을 적용하지 않는다. 신규 환율 변경은 FC 발행 cohort 또는 새로운 정책의 설계가 별도로 필요하므로 Phase 1 범위에서 금지한다. monthly_funding_krw_limit은 SDD v1.0에서 승인된 기술 기준이며 실제 예산 확보 및 가족 적용 동의 후 사용한다.

## 2. 핵심 관계

```mermaid
erDiagram
    FAMILY ||--o{ MEMBER : contains
    FAMILY ||--o{ FC_POLICY : version
    FAMILY ||--o{ BUDGET_PERIOD : controls
    MEMBER ||--o{ CONSENT : records
    MEMBER ||--o{ SHARE_GRANT : grants
    MEMBER ||--|| FC_WALLET : owns
    FC_WALLET ||--|{ FC_ACCOUNT : buckets
    FC_JOURNAL ||--|{ FC_POSTING : contains
    FC_ACCOUNT ||--o{ FC_POSTING : receives
    FC_WALLET ||--o{ FC_HOLD : reserves
    MEMBER ||--o{ FC_TRADE : participates
    FC_TRADE ||--o{ TRADE_CONSENT : approves
    FC_TRADE ||--o| FC_HOLD : locks
    MEMBER ||--o{ CASHOUT_REQUEST : requests
    CASHOUT_REQUEST ||--o| FC_HOLD : locks
    CASHOUT_REQUEST ||--o{ PAYOUT_CLAIM : processing
    KRW_JOURNAL ||--|{ KRW_POSTING : contains
    KRW_ACCOUNT ||--o{ KRW_POSTING : receives
    MEMBER ||--o{ ACTION_DEFINITION : owns
    ACTION_DEFINITION ||--o{ ACTION_LOG : tracks
    ACTION_LOG ||--o{ VP_ENTRY : records
    MEMBER ||--o{ REVIEW : writes
    FAMILY ||--o{ SUPPORT_EXPENSE : records
```

가족 귀속 및 권한 확인은 모든 관계에 추가 적용한다. FC_HOLD는 trade 또는 cashout 중 정확히 하나만 참조할 수 있다. 모든 FC/KRW 저널의 명령 출처와 연결 근거가 감사 가능해야 한다.

## 3. 엔티티 계약

### 3.1 Family, 정책, 참여

| 테이블 | 필드 (주요 타입) | 제약·의미 |
|---|---|---|
| family | id UUID PK, name text, timezone text, economy_mode enum, created_at timestamp | economy_mode NORMAL/FROZEN; 가족 경제 쓰기 명령 공통 잠금 행 |
| member | id UUID PK, family_id UUID NN, auth_subject UUID/text NN, alias text, role enum, status enum, created_at timestamp | role PARENT_ADMIN/PARENT/CHILD; status INVITED/ACTIVE/PAUSED/WITHDRAWN; UQ(auth_subject); 미동의 비활성 |
| consent | id UUID PK, family_id, member_id, kind enum, policy_version, decision enum, recorded_at, actor_id, withdrawn_at nullable | 자발적 본인 동의/철회 이력; 부모가 자녀를 대신 ACTIVE 처리하지 않음 |
| share_grant | id UUID PK, family_id, owner_id, grantee_id, scope enum, granted_at, revoked_at nullable | scope ACTION_SUMMARY/ACTION_DETAIL/REVIEW; 기본값 비공개; 자기 grant 철회 가능 |
| fc_policy | id UUID PK, family_id, version int, effective_at timestamp, 정책 §1 전체, approved_at nullable, status enum | UQ(family_id,version); 기존 유통 FC 환율 변경 금지 |
| family_invite | id UUID PK, family_id, target_member_id, token_hash, expires_at, used_at nullable, revoked_at nullable | 원문 토큰 저장 금지, 1회 사용 |
| budget_period | family_id, month char(7), mint_fc bigint, funded_krw bigint, payout_fc bigint, payout_reserved_fc bigint, status enum | PK(family_id,month); 값 >=0; 원장과 claim에서 재계산 가능한 projection |
| member_payout_period | family_id, member_id, month, payout_fc bigint, payout_reserved_fc bigint | PK(family_id,member_id,month); 월 지급 한도 projection |

withdrawn 구성원은 신규 발행·거래·Action 입력을 중단할 수 있으나 기존 FC 잔액/거래 열람, 안전한 잔액 정리 요청 및 이미 지급된 현금 수령 확인 경로는 유지한다. 권한은 SDD를 따른다.

### 3.2 FC 지갑·복식 원장

| 테이블 | 필드 (주요 타입) | 제약 |
|---|---|---|
| fc_wallet | id UUID PK, family_id, member_id, status enum, created_at | UQ(family_id,member_id); ACTIVE/PAUSED |
| fc_account | id UUID PK, family_id, wallet_id nullable, kind enum, balance bigint NN, updated_at | MEMBER_AVAILABLE/MEMBER_HELD면 wallet 필수·잔액>=0, ISSUANCE/RETIRED면 wallet null·가족별 종류 유일, ISSUANCE<=0, RETIRED>=0 |
| fc_journal | id UUID PK, family_id, kind enum, command_id UUID NN, ref_type enum, ref_id UUID NN, policy_id UUID, actor_id UUID, posted_at timestamp, reversal_of nullable, reason_code enum | UQ(family_id,command_id,kind,ref_type,ref_id) 보조; 의미별 유일 제약 별도; 변경·삭제 금지 |
| fc_posting | id UUID PK, family_id, journal_id, account_id, delta_fc bigint NN, line_no int NN | CK(delta_fc!=0), UQ(journal_id,line_no), 같은 가족의 FK, journal별 합=0 커밋 검증 |
| fc_hold | id UUID PK, family_id, wallet_id, trade_id nullable, cashout_id nullable, quantity_fc bigint NN, status enum, lock_journal_id, close_journal_id nullable, created_at, closed_at nullable | CK(quantity_fc>0); trade/cashout XOR; ACTIVE/RELEASED/CONSUMED; 거래/요청당 1 hold, 종료는 원장과 동일 트랜잭션 |
| fc_grant | id UUID PK, family_id, beneficiary_id, category enum, quantity_fc bigint, approval_actor_id, journal_id, created_at, reason_code | trial_grant는 구성원별 단 1건(UQ 부분 인덱스), MINT 이벤트와 1:1 |

fc_account.balance는 성능용 projection이다. (wallet_id,kind)의 구성원계정 유일성, (family_id,kind)의 시스템계정 유일성을 partial unique 제약으로 보장한다.

FC 저널 종류: MINT, LOCK, UNLOCK, TRANSFER, BURN, TRANSFER_REVERSAL. PAYOUT_RECORDED는 FC balance 변화가 없으므로 FC posting을 만들지 않고 KRW PAY와 CashOutRequest/AuditEvent에 기록한다. 기존 PRD의 논리 이벤트를 보존하되 금액이 0인 원장 기입을 생성하지 않는다.

### 3.3 거래와 당사자 합의

| 테이블 | 필드 | 제약 |
|---|---|---|
| fc_trade | id UUID PK, family_id, proposer_id, payer_id, recipient_id, type enum, quantity_fc bigint, reason_code enum, short_description text, status enum, revision int, policy_id, created_at, updated_at | payer!=recipient, quantity>0, type GIFT/OPTIONAL_ITEM/EXTRA_CONTRIBUTION/OTHER_ALLOWED, 변경 시 새 제안 |
| trade_consent | id UUID PK, family_id, trade_id, member_id, stage enum, decision enum, trade_revision int, recorded_at | stage PARTY_AGREEMENT/PARENT_REVIEW/PAYER_FINAL_ACCEPT/FULFILLMENT; 참여 구성원·역할 검증, 현재 revision만 적용 |
| trade_resolution | id UUID PK, family_id, trade_id, actor_id, outcome enum, reason_code, created_at | 분쟁 보류·해결 근거, 원장 원본 변경 금지 |

trade.status enum: PROPOSED, AGREED, REVIEWED, LOCKED, DISPUTED, COMPLETED, CANCELLED.

합의는 현재 revision과 양측 ID에 묶이며 임의로 대리 입력할 수 없다. 금액/당사자/사유 수정은 새 제안을 생성한다. 자녀가 참여하는 거래는 별개 부모 검토가 필요하고 검토자도 당사자일 경우 보류한다. FULFILLMENT는 양측 기록이 충족되어야 한다(선물도 수취 동의). 완료 및 hold 소비를 동시에 커밋한다.

### 3.4 현금화 요청·처리권

| 테이블 | 필드 | 제약 |
|---|---|---|
| cashout_request | id UUID PK, family_id, applicant_id, quantity_fc bigint NN, amount_krw bigint NN, purpose_short text, policy_id, status enum, revision int, reviewer_id nullable, requested_at, approved_at nullable, paid_at_actual nullable, payout_recorded_at nullable, acknowledged_at nullable, completed_at nullable | 신청자는 CHILD; q>0; amount_krw=q*rate snapshot; 지급 전까지만 단순 취소 |
| payout_claim | id UUID PK, family_id, cashout_id, operator_id, quantity_fc bigint, reserved_krw bigint, reserved_month char(7), scheduled_date date, status enum, activated_at, ended_at nullable, resolution_reason nullable | 요청자·수량·환율 불변; ACTIVE/UNCERTAIN 중 요청당 1건(UQ 부분 인덱스); 새 Claim은 이전 미지급이 확정/종료된 경우만 |
| payout_record | id UUID PK, family_id, cashout_id, claim_id, operator_id, quantity_fc, amount_krw, actual_paid_at timestamp, actual_paid_local_date date, actual_paid_month char(7), recorded_at, evidence_note nullable, exception_code nullable, krw_pay_journal_id | UQ(family_id,cashout_id), UQ(claim_id), UQ(krw_pay_journal_id); 실제 지급 사실 1건; 직접 은행 데이터 불필요 |
| cashout_resolution | id UUID PK, family_id, cashout_id, claim_id nullable, actor_id, witness_id nullable, outcome enum, reason_code, recorded_at | 지급 여부 대조·이의·정정 기록; 일반 지급 담당자와 다른 확인자 우선 |
| payout_incident | id UUID PK, family_id, cashout_id, claim_id, observed_amount_krw nullable, observed_paid_at nullable, reported_by, reason_code, status enum, recorded_at | 실제 금액 불일치·중재 사고 기록; 정상 PAY/BURN으로 위장하지 않고 FROZEN 유지; 해결 이력 보존 |

cashout_request.status enum:
REQUESTED, APPROVED, CLAIMED, UNCERTAIN, PAID_PENDING_ACK, DISPUTED, COMPLETED, CANCELLED, REJECTED.

payout_claim.status enum:
ACTIVE, UNCERTAIN, RELEASED, PAID.

지급 처리권은 하루 단위 운영(예약일 KST). 월/일을 넘겨 새로운 실제 지급을 시도하지 않으며 미지급 독립 확인 후 예약을 해제하고 새로 획득한다. 오프라인에서 지급 여부가 불확실할 경우 자동 만료시키지 않는다. 뒤늦게 확인한 실제 지급의 실제 일자가 예약 월과 다르면 예외 기록 후 경제 운영을 FROZEN으로 전환한다. 실제 지급 사실을 누락하지 않도록 감사 가능한 예외 경로를 두되 정상 지급 승인 제한을 우회하는 기능으로 쓰지 않는다.

### 3.5 KRW 준비금 보조 원장

| 테이블 | 필드 | 제약 |
|---|---|---|
| krw_account | id UUID PK, family_id, kind enum, balance_krw bigint | UQ(family_id,kind); FUND_SOURCE<=0; 나머지>=0 |
| krw_journal | id UUID PK, family_id, command_id, kind enum, ref_type enum, ref_id, actor_id, policy_id, posted_at, effective_month char(7), reversal_of nullable | 불변 이벤트; 연결 근거 필수; PAY는 실제 지급 월 |
| krw_posting | id UUID PK, family_id, journal_id, account_id, delta_krw bigint, line_no int | CK(delta_krw!=0); UQ(journal_id,line_no); 같은 가족 FK; 저널 합계=0 |
| fund_record | id UUID PK, family_id, amount_krw, confirmed_by, confirmed_at, month, note_short, krw_journal_id | 관리자 실제 확보 확인; UQ(krw_journal_id); 기본 용돈과 별개 |
| fund_correction | id UUID PK, family_id, original_fund_id, amount_krw, verified_by, approved_by, reason_code, krw_journal_id, created_at | FREE 잔액 범위만; 원본보다 누적 정정량 초과 금지 |

krw_account.kind: FUND_SOURCE, FREE, BACKED, CLAIMED, PAID.
krw_journal.kind: FUND, ALLOCATE, RESERVE, RELEASE, PAY, FUND_REVERSAL.
실제 준비금 또는 물리 현금은 앱 외부에 있으며 기록은 관리자의 확인에 의존한다.

### 3.6 VP와 기타 (원장 분리)

| 테이블 | 필드 | 제약 |
|---|---|---|
| action_definition | id UUID PK, family_id, logical_action_id UUID, owner_id, title, category, vp_per_unit bigint, period_unit, target_units int, max_units_per_day int, version, status, valid_from, valid_to nullable, agreed_at | action 논리 ID+version 유일; 본인 합의 필수, 금지 가치 카테고리 제외 |
| action_log | id UUID PK, family_id, member_id, action_definition_id, local_date date, unit_count int, status enum, supersedes_id nullable, recorded_at | COMPLETED/REST/VOID; 1일 유효 기록·횟수 제한; REST는 0 VP |
| vp_entry | id UUID PK, family_id, member_id, action_log_id, delta_vp bigint, reversal_of nullable, created_at | 적립 1회; 정정은 이전 기록의 취소 및 새 적립으로 추적, FC/KRW와 무관; 유효 총 VP 0 이상 |
| support_expense | id UUID PK, family_id, month char(7), category enum, amount_krw bigint, input_kind enum, actor_id, recorded_at | input_kind ACTUAL/EXAMPLE; 통계 분리; FC와 연결 FK 없음 |
| allowance_entry | id UUID PK, family_id, member_id, month, amount_krw, note_short, created_at | 기본 용돈 기록; FC 지급·차감 연계 없음 |
| review | id UUID PK, family_id, member_id, period_start date, text_private text, shared_summary nullable, visibility enum, created_at | 기본 PRIVATE; 공유 grant 확인; 기록 없어도 제재 없음 |

VP 정정은 기록 오류 수정에만 사용하며 벌점·가족 채무 개념이 아니다. 부모도 자신의 Action과 회고를 갖는다.

### 3.7 감사·명령·검증

| 테이블 | 필드 | 제약 |
|---|---|---|
| command_receipt | id UUID PK, family_id, actor_id, idempotency_key text, request_hash text, operation enum, resulting_ref UUID nullable, outcome enum, response_safe jsonb, created_at | UQ(family_id,actor_id,idempotency_key); 동일 payload 재시도 결과 재사용; 다른 payload 거절; 민감내용 응답 축소 |
| audit_event | id UUID PK, family_id, actor_id, operation, ref_id, old_state nullable, new_state nullable, reason_code, command_id nullable, recorded_at | append-only; 본문의 사적 회고·비밀번호·토큰 저장 금지 |
| reconciliation_run | id UUID PK, family_id, started_at, finished_at, result enum, findings jsonb, reviewed_by nullable, closed_at nullable | 정상/불일치, 관련 ID 및 검증 코드; 개인 민감내용 제외 |

## 4. 원장 Posting 계약

모든 표에는 계정별 변화량을 기재한다. q는 FC 수량, w는 q×100 KRW.

| FC 이벤트 | posting 1 | posting 2 | 필수 참조 |
|---|---|---|---|
| MINT | ISSUANCE -q | 수취자 AVAILABLE +q | fc_grant |
| LOCK | 지급자 AVAILABLE -q | 지급자 HELD +q | fc_hold |
| UNLOCK | 지급자 HELD -q | 지급자 AVAILABLE +q | fc_hold |
| TRANSFER | 지급자 HELD -q | 수취자 AVAILABLE +q | fc_trade + fc_hold |
| BURN | 신청자 HELD -q | RETIRED +q | cashout_request + fc_hold |
| TRANSFER_REVERSAL | 역송금자 HELD -q | 상대 AVAILABLE +q | 새 합의 거래 + 원 TRANSFER |

| KRW 이벤트 | posting 1 | posting 2 | 필수 참조 |
|---|---|---|---|
| FUND | FUND_SOURCE -w | FREE +w | fund_record |
| ALLOCATE | FREE -w | BACKED +w | FC MINT grant |
| RESERVE | BACKED -w | CLAIMED +w | payout_claim |
| RELEASE | CLAIMED -w | BACKED +w | payout_claim |
| PAY | CLAIMED -w | PAID +w | payout_record |
| FUND_REVERSAL | FREE -w | FUND_SOURCE +w | fund_correction |

### 4.1 데이터베이스 강제 검증

단순 CHECK 제약만으로 여러 행의 합계 또는 참조 상태를 보장할 수 없으므로 다음을 적용한다.

- UQ/CK/FK: 타입·가족 경계·부분 유일성·비음수 계정·정수 수량.
- 보호된 PostgreSQL 명령 함수 또는 서버 전용 트랜잭션: family row 락, 단일 쓰기 경로, 계정 잔액 변경과 journal/hold/state의 원자적 기록.
- DEFERRABLE constraint trigger 등 커밋 시 다중행 검증: 각 journal의 posting 최소 2개, delta 합 0, 이벤트 kind에 맞는 계정·참조·q, hold/잔액 일치. 구체 함수 구현을 migration/TDD로 검증한다.
- 직접 INSERT/UPDATE/DELETE 금지: 저널·posting·완료 기록은 좁은 명령 역할만 append. 관리자도 원본 수정 금지.
- 의미 유일성: 각 grant MINT, hold LOCK 및 종료 이벤트(UNLOCK 또는 TRANSFER/BURN), payout_record PAY, cashout BURN 각각 1건. 조건별 unique keys 및 상태 전이 검사 동시 적용.
- 신규 발행은 FC MINT와 KRW ALLOCATE를 같은 DB 트랜잭션에서 기록. Claim RESERVE, 지급 PAY는 요청 상태 및 budget projection과 같이 기록. 수령 확인 BURN은 상태와 잠금 소비를 같이 기록.
- reconciliation에서 모든 projection을 journal/posting으로 다시 계산 가능. 외부 API로 balance 직접 쓰기 금지.

## 5. 명령 API 공통 계약

경로는 /api/v1 을 기준으로 한다. 읽기·쓰기 모두 인증 및 family membership 확인. 본문에 actor_id, family_id, 현재 잔액·환율을 요구하지 않으며 서버가 결정한다.

쓰기 Header: Idempotency-Key (UUID 또는 128-bit 이상 무작위 식별자), 콘텐츠 타입 application/json.

body에는 해당 aggregate의 expected_version 또는 revision이 있는 대상에 값을 포함한다. 서로 다른 명령의 재요청도 상태·의미 유일성으로 방지한다. 같은 key+정규화 payload hash는 기존 결과, 같은 key+다른 payload는 409 반환한다. 인증·권한은 재응답 시에도 검증한다. 일시적 DB 오류는 전체 rollback하여 재시도 가능, 결정된 결과는 명령 영수증 보관; 물리 지급은 자동 재시도하지 않는다.

응답 예시:

```json
{
  "commandId": "uuid",
  "resourceId": "uuid",
  "status": "REQUESTED",
  "version": 1,
  "wallet": {"availableFc": 20, "heldFc": 10, "totalFc": 30}
}
```

오류 예시:

```json
{
  "error": {"code": "INSUFFICIENT_AVAILABLE_FC", "message": "사용 가능한 FC가 부족합니다."},
  "requestId": "uuid"
}
```

오류 응답은 다른 가족의 데이터 존재 여부나 임의 내부 로그를 노출하지 않는다. 실패·불확실 상태를 완료로 표시하지 않는다.

### 5.1 가족·Action·VP·회고 API

| Method + Path | 필수 입력 | 주 권한 및 효과 |
|---|---|---|
| POST /family/consents | policyVersion, decision | 본인 동의/철회 기록 |
| POST /action-proposals | title, category, ownerId, vpPerUnit, recurrence, targetUnits, maxUnitsPerDay | 본인 또는 제안 권한 |
| POST /actions/{id}/accept | revision | 대상자 본인 동의, 향후 적용 |
| POST /actions/{id}/logs | localDate, unitCount, status, version | 본인, 중복 적립 방지 |
| POST /action-logs/{id}/correct | correctedUnitCount, reason | 본인 정정 |
| GET /me/growth | month | 본인 VP, 공유 기준에 맞춘 타인 조회 별도 |
| POST /reviews | periodStart, note, sharedSummary? | 본인, 기본 PRIVATE |
| POST /share-grants | granteeId, scope | 기록 소유자 |
| POST /participation/pause | reasonCode? | 본인, 기존 잔액 보존 |
| GET /support-expenses | month | 관리자 및 합의된 요약 접근 |
| POST /support-expenses | month, category, amountKrw, inputKind | 관리자, FC/VP 변경 없음 |
| POST /allowance-entries | memberId, month, amountKrw | 관리자, FC/VP 변경 없음 |

### 5.2 FC 준비금 및 발행 API

| Method + Path | 필수 입력 | 효과 및 검증 |
|---|---|---|
| GET /me/wallet | 없음 | 가용·잠금·합계, 현재 정책 |
| GET /me/fc-transactions | cursor, limit | 본인 거래 원장 읽기 |
| GET /admin/budget | month | 한도·준비금·지급 예약·누계 (별도 수치 표시) |
| POST /admin/funds | amountKrw, confirmation, reference | 실제 확보 확인; FUND, 월 예산 검증 |
| POST /admin/grants | beneficiaryId, quantityFc, category, reasonCode | 활성·동의, 예산·한도, MINT+ALLOCATE |
| POST /admin/fund-corrections | originalFundId, amountKrw, reasonCode | 별도 검토, 미배정 FREE 범위, FUND_REVERSAL |

발행 요청 예시 (합성 ID):

```json
{
  "beneficiaryId": "00000000-0000-4000-8000-000000000001",
  "quantityFc": 30,
  "category": "TRIAL_GRANT",
  "reasonCode": "VOLUNTARY_PILOT"
}
```

### 5.3 가족 거래 API 상태·효과

| Method + Path | 요청 | 허용 actor / 선행 상태 | 성공 상태·원장 |
|---|---|---|---|
| POST /trades | payerId, recipientId, type, quantityFc, reasonCode | 당사자, ACTIVE | PROPOSED |
| POST /trades/{id}/agree | revision | 각 당사자 / PROPOSED | 양측 완료 시 AGREED |
| POST /trades/{id}/review | revision, decision | 독립 부모 / AGREED (자녀 거래) | REVIEWED 또는 CANCELLED |
| POST /trades/{id}/lock | revision | 지급자 / REVIEWED | LOCKED + LOCK |
| POST /trades/{id}/confirm-fulfillment | revision | 각 당사자 / LOCKED | 양측 확인 시 COMPLETED + TRANSFER, hold CONSUMED |
| POST /trades/{id}/cancel | revision, reasonCode | 당사자 또는 합의된 중재자 / 미완료·분쟁 없음 | CANCELLED, 필요 시 UNLOCK |
| POST /trades/{id}/dispute | revision, reasonCode | 당사자 / LOCKED | DISPUTED, 잠금 유지 |
| POST /trades/{id}/resolve | decision, reasonCode | 검토자 및 당사자 합의 | 확인된 취소는 UNLOCK; 이행 재검토는 LOCKED |
| POST /trades/{id}/reversal-proposals | reasonCode | 원래 당사자 / COMPLETED | 반대방향 신규 제안, 동일 합의·잠금·검토 |

부모 간 거래의 경우 양측 합의가 충족되면 자동 REVIEWED를 기록하여 자녀 검토 단계만 생략한다. 검토 결과가 불확실할 때 지급을 진행하지 않는다. 확인 완료 후 취소는 불가; 반대방향 거래가 완료될 때 TRANSFER_REVERSAL을 기록한다.

### 5.4 현금화 API

| Method + Path | body | actor / 선행 상태 | 성공 상태·원장 |
|---|---|---|---|
| POST /cashouts | quantityFc, purposeShort | 자녀 본인 / ACTIVE | REQUESTED + FC LOCK |
| POST /cashouts/{id}/approve | revision | 지정 부모 / REQUESTED | APPROVED |
| POST /cashouts/{id}/reject | revision, reasonCode | 부모 / REQUESTED | REJECTED + FC UNLOCK |
| POST /cashouts/{id}/cancel | revision, reasonCode | 신청자 / REQUESTED 또는 APPROVED, Claim 없음 | CANCELLED + FC UNLOCK |
| POST /cashouts/{id}/claim | revision, scheduledDate | 지정 부모 / APPROVED | CLAIMED + KRW RESERVE, 월 지급 한도 예약 |
| POST /cashouts/{id}/record-payout | claimId, actualPaidAt, confirmation | 처리권 담당자 / CLAIMED, 날짜·금액 검증 | PAID_PENDING_ACK + PAY, claim PAID |
| POST /cashouts/{id}/mark-uncertain | claimId, reasonCode | 담당자 또는 관리 운영자 / CLAIMED | UNCERTAIN, 예약 유지 |
| POST /cashouts/{id}/reconcile-claim | claimId, outcome, reasonCode, witness? | 독립 확인자 / CLAIMED 또는 UNCERTAIN | 미지급 확인: RELEASE+APPROVED; 지급 확인: PAY+PAID_PENDING_ACK; 불확실: 유지 |
| POST /cashouts/{id}/acknowledge | revision, received=true | 신청자 / PAID_PENDING_ACK 또는 중재된 DISPUTED | COMPLETED + FC BURN, hold CONSUMED |
| POST /cashouts/{id}/dispute | revision, reasonCode | 신청자 / PAID_PENDING_ACK | DISPUTED, FC 잠금 유지 |
| POST /cashouts/{id}/report-incident | claimId, observedAmountKrw?, observedPaidAt?, reasonCode | 담당자 또는 관리자 | 지급 사고 사실 기록, 경제 FROZEN, 기존 hold·예약 유지 |
| GET /cashouts/{id} | 없음 | 신청자, 승인된 부모 | 본인 요청 상태·예약·지급 기록 |

같은 출금의 지급 기록은 유일. amountKrw는 최초 정책 기준의 quantityFc×100으로 서버가 계산하며 임의 수정/부분 지급 금지. 실제로 다른 금액이 지급되었거나 날짜가 다른 예외를 발견하면 일반 record-payout을 반복하지 않고 관리자 대조·동결·사실 기록 후 정정안으로 진행한다. 실제 지급 금액이 다르면 payout_incident에 사실을 기록한다. 이때 정상 원장에 미확정 금액을 강제로 반영하지 않고 FROZEN 상태에서 실제 교육 예산과 기록의 차이를 추적한다. 별도 승인된 정산 정책이 나오기 전에는 자동 지급/소각/해제를 하지 않는다. 금액이 다른 물리적 지급을 임의 FC 소각으로 맞추지 않는다. 일반적인 정확 금액의 지연 지급 확인은 reconcile-claim에서 실제 일자와 예외 근거를 기록한다. 이때 실제 지급 한도 위반도 감사하고 신규 발행/지급을 동결한다.

현금화 신청 예시:

```json
{"quantityFc":30,"purposeShort":"저축 연습"}
```

서버 응답 예시:

```json
{
  "cashoutId":"00000000-0000-4000-8000-000000000010",
  "quantityFc":30,
  "amountKrw":3000,
  "status":"REQUESTED",
  "wallet":{"availableFc":0,"heldFc":30,"totalFc":30}
}
```

### 5.5 감사 및 운영

| API | 권한/효과 |
|---|---|
| GET /admin/reconciliation | 관리자; 최근 검증 및 불변식 결과 |
| POST /admin/reconciliation/run | 관리자; 가족 락 하에 일관 스냅샷 검사 |
| POST /admin/economy/freeze | 관리자 및 감사 이벤트 |
| POST /admin/economy/resume | 독립 검토·정합성 통과 후 정상화, 감사 |
| GET /my-export | 본인 기록 및 합의 범위 내 내보내기 |
| GET /command-receipts/{key} | 본인 명령 결과 조회, 재지급 유도 없이 상태 확인 |

FROZEN에서는 새 발행·거래·지급 처리권을 금지하고, 확인된 지급 사실 기록/정정/수령 확인과 원장 대조만 제한 허용한다.

### 5.6 표준 오류

| HTTP | code | 의미 |
|---|---|---|
| 400 | INVALID_INPUT | 정수·길이·범위·enum 오류 |
| 401 | AUTH_REQUIRED | 인증 필요 |
| 403 | FORBIDDEN / CONSENT_REQUIRED | 권한 또는 참여 동의 부족 |
| 404 | NOT_FOUND | 접근 허용되지 않은 리소스 포함, 존재 여부 노출 금지 |
| 409 | IDEMPOTENCY_CONFLICT | 같은 key의 다른 payload |
| 409 | STATE_CONFLICT / VERSION_CONFLICT | 상태 또는 revision 충돌 |
| 409 | INSUFFICIENT_AVAILABLE_FC | 가용 FC 부족 |
| 409 | INSUFFICIENT_FUNDS | 교육 준비금 부족 |
| 409 | MONTHLY_MINT_LIMIT | 신규 발행 상한 |
| 409 | MONTHLY_FUND_LIMIT | 신규 예산 등록 상한 |
| 409 | CHILD_PAYOUT_LIMIT / FAMILY_PAYOUT_LIMIT | 실제 지급+예약 한도 |
| 409 | CLAIM_ALREADY_ACTIVE / CLAIM_DATE_EXPIRED | 처리권 중복 또는 지급일 경과 |
| 409 | ECONOMY_FROZEN / DISPUTE_PENDING | 운영 중단/해결 대기 |
| 422 | PROHIBITED_TRADE | 금지 항목 또는 부모 현금화 등 |
| 503 | TEMPORARY_FAILURE | 미확정 오류; 조회 후 안전한 명령 재시도 |

## 6. 정합성 시나리오 (계산 예시, 실제 가족 데이터 아님)

가상의 참여 자녀 A/B/C에게 시범 30 FC씩 지급하는 상황을 구성한다.

| 사건 | 가용 A | 잠금 A | B 가용 | C 가용 | Q 유통 | FREE 원 | BACKED 원 | CLAIMED 원 | PAID 원 | P 지급소각대기 FC |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| FUND 30,000원 | 0 | 0 | 0 | 0 | 0 | 30000 | 0 | 0 | 0 | 0 |
| 각각 30 FC MINT (90) | 30 | 0 | 30 | 30 | 90 | 21000 | 9000 | 0 | 0 | 0 |
| A→B 10 FC LOCK | 20 | 10 | 30 | 30 | 90 | 21000 | 9000 | 0 | 0 | 0 |
| TRANSFER 완료 | 20 | 0 | 40 | 30 | 90 | 21000 | 9000 | 0 | 0 | 0 |
| A 20 FC 현금화 신청 | 0 | 20 | 40 | 30 | 90 | 21000 | 9000 | 0 | 0 | 0 |
| 지급 처리권 획득 | 0 | 20 | 40 | 30 | 90 | 21000 | 7000 | 2000 | 0 | 0 |
| 2,000원 수동 지급 기록 | 0 | 20 | 40 | 30 | 90 | 21000 | 7000 | 0 | 2000 | 20 |
| A 수령 확인·BURN | 0 | 0 | 40 | 30 | 70 | 21000 | 7000 | 0 | 2000 | 0 |

검증:
- 신규 발행량 90, 누적 소각 20 → 순유통량 70 FC.
- 최종 준비금 BACKED+CLAIMED = 7,000원 = 100 × (70−0).
- 미배정·미지급·지급 누계 = 21,000+7,000+0+2,000 = 30,000원.
- 가족 간 전송은 신규 FC 발행이나 KRW 지급이 아니다.
- A의 해당 월 사용한 지급 한도 20 FC, 잔여 80 FC. 가족 지급 한도 280 FC 잔여. 월 신규 발행 한도 잔여 210 FC.

## 7. TDD로 넘길 계약 검증 매트릭스

| ID | 검증 | 수용 기준 |
|---|---|---|
| DC-01 | FC/KRW 저널 단위 0합 | 실패 저널 전체 rollback |
| DC-02 | 두 동시 잠금 20/20, 가용 30 | 최대 1건 성공, 음수 없음 |
| DC-03 | 멱등 key 중복 및 다른 body 재사용 | 한 번만 기록, 다른 body 409 |
| DC-04 | 서로 다른 key로 동일 BURN/PAY 요청 | 의미 유일성으로 한 번만 성공 |
| DC-05 | 준비금 없이 MINT, 월 301 FC | 거절 |
| DC-06 | 거래 완료 전 조건 변경 | 이전 동의로 완료 불가 |
| DC-07 | 타 가족 ID, 자녀 관리자 명령 강제 | 차단 및 감사 기록 |
| DC-08 | Claim 두 부모 동시 요청 | 요청당 단일 처리권 |
| DC-09 | 지급 후 ACK 전 Q·P·BACKED | 등식 및 FC 잠금 유지 |
| DC-10 | 지급 실패 불확실, 재지급·취소 | 금지, 재원 예약 및 FC 잠금 유지 |
| DC-11 | ACK 중복/취소 시도 | 소각 최대 1, 지급 후 UNLOCK 금지 |
| DC-12 | 100/300 FC 지급 한도 경쟁 | 예약 포함 검증으로 초과 승인 없음 |
| DC-13 | 월말 Claim 및 지연 지급 확인 | 날짜 검증·실제 사실 기록, 위반 시 동결 |
| DC-14 | 미지급 확인 후 Claim 반환 | 재원 BACKED 복귀, FC hold 유지 |
| DC-15 | 거래 취소 vs 동시 완료 | 두 최종 상태 중 하나, hold 종료 한 번 |
| DC-16 | 복원 후 원장-실제 지급 불일치 | 운영 동결, 대조 전 재지급 금지 |
| DC-17 | 기본 지원·VP 기록 | FC/KRW 준비금에 영향 없음 |
| DC-18 | 참여 중단 중 기존 지급 확인 | 신규 거래 금지, 기존 안전 정리 가능 |
| DC-19 | 가족 공유 범위 철회 | 타인의 사적 회고 접근 차단 |
| DC-20 | 정상 시나리오 전 단계 INV 검증 | 모든 식 만족 |

본 계약과 정합성 시나리오는 구현 전 문서이며 실제 PostgreSQL 동시성 테스트는 후속 TDD/개발 단계에서 수행한다.
