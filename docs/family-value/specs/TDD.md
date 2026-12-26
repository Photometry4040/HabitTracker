---
title: Family Value — Test Design Document
version: 1.0.0
date: 2026-12-25
status: 기획 승인 · Phase 1.2 테스트 기준선
approved_at: 2026-12-25
baseline: INTENT v1.0.0 / FAMILY_CONSTITUTION v1.0.0 / PRD v1.0.0 / SDD v1.0.0 / DATA_CONTRACT v1.0.0
execution_status: NOT_RUN
---

# Family Value — TDD

## 0. 목적과 범위

승인된 PRD, SDD, DATA_CONTRACT v1.0을 구현 전 테스트 가능한 계약으로 변환한다. 2026-12-25 기획자가 TDD의 6개 검토 항목을 승인해 본 문서를 v1.0 테스트 기준선으로 확정했다. 실제 DB, API, UI, 권한 및 보안 검증은 아직 실행하지 않았다. 기준선 변경은 영향 분석과 재승인을 거친다.

FC는 외부 유통 화폐나 투자 대상이 아닌 가족 내부 학습 단위다. 실제 현금 지급은 부모가 수동으로 수행하므로 앱의 안전한 상태 기록과 별도의 실제 지급 대조가 필요하다. 테스트에는 실제 가족 데이터·실제 현금·실제 금융 계정을 사용하지 않는다.

### 0.1 검증 우선순위

| 등급 | 의미 |
|---|---|
| P0 | 자녀 보호, 원장/예산 정합성, 권한, 지급 안전. 미통과 시 실제 가족 시범 운영 금지 |
| P1 | 사용자 흐름·접근성·성능 등 품질. 실패 영향 분석 및 기획자 판단 필요 |
| P2 | 편의·부가 개선. MVP 이후 별도 판단 |

### 0.2 기본 정책

- 환산율: 1 FC = 100원.
- 가족 월 신규 발행 상한 300 FC, 신규 준비금 등록 상한 30,000원.
- 자녀 1인 월 지급 한도 100 FC, 가족 월 지급 한도 300 FC.
- 최초 30 FC 시범 지급은 실제 가족 합의 후 참여 자녀별 1회; 테스트에서는 합성 계정 사용.
- VP 및 생활지원 장부와 FC/KRW 원장은 독립.
- 부모는 현금화 불가. 자녀 참여 거래는 양측 동의와 독립 부모 검토.
- 시간대 Asia/Seoul. 월간 발행은 저널 커밋 월; 지급은 실제 지급 월.
- 물리 지급 불확실 시 재지급·자동 예약 해제 금지.
- 기본 생활지원, 존중, 사과, 신앙, 기본 책임을 FC 거래 또는 벌금에 연결하지 않는다.

## 1. 테스트 아키텍처

| 계층 | 도구 후보 | 범위 | 대체로 허용되지 않는 것 |
|---|---|---|---|
| UT | Vitest | 정수 검증, 상태 머신, 한도 계산, 정책·role 판정, 기준 모델 | UT만 통과하고 경제 기능 완료 주장 |
| DB | 실제 PostgreSQL + 격리된 테스트 DB | 제약·RLS·저널·트랜잭션·경쟁·rollback | SQLite·메모리로 동시성 대체 |
| API | Vitest/HTTP 통합 실행 | 인증·권한·상태·응답·멱등키·에러 | 서버 내부 관리자 권한만 사용 |
| E2E | Playwright | 부모·자녀의 실제 UI 흐름, 중복 클릭, 개인정보 노출 | 스크린샷만으로 서버 정합성 판정 |
| OPS | 별도 스테이징 및 운영 훈련 | 지급 불확실·백업 복원·동결/재개·실제 지급 대조 | 실제 현금·실제 자녀 데이터 사용 |

스키마 migration과 테스트 코드는 승인된 데이터 계약으로부터 작성한다. 단위 테스트부터 시작하되 경제 원장과 권한은 반드시 실제 DB/API 통합 테스트에서 검증한다.

## 2. 합성 데이터 Fixture 및 테스트 격리

| Fixture | 구성 |
|---|---|
| FX-00 | 가족 F1: 부모 관리자 P1/P2, 자녀 A/B/C. 가족 F2: 부모 P3, 자녀 D. 모두 합성 ID |
| FX-01 | F1 활성·동의 구성원 5명, 모든 FC/KRW 계정 0, 시스템 계정 생성 완료 |
| FX-02 | F1 P1이 30,000원 FUND, A/B/C 각각 30 FC 최초 MINT; Q=90, FREE=21,000, BACKED=9,000 |
| FX-03 | F1 A 30 FC, B/C 0 FC, 준비금 3,000원, 별도 잔액·신규 발행 한도 적합 |
| FX-04 | F1 월 신규 발행 290 FC(미지급 재원 29,000원), FREE 1,000원, 당월 새 fund 30,000원 |
| FX-05 | 서로 다른 실제 지급 한도·예약 상태. 정상 명령으로 만든 원장 및 조회 projection에서 산출 |
| FX-06 | 미동의 U, 일시 중단 W, 타가족 D, 인증 없는 계정, 각 권한·공개 범위 fixture |
| FX-07 | KST 월 경계 2027-01-31 23:59:59 → 2027-02-01 00:00:00 (서버 시계 제어) |

테스트별 DB/schema를 격리 또는 초기화하고, 공통 fixture는 공식 명령을 통해 구축하는 것을 기본으로 한다. 원장 손상·권한 우회 테스트만 해당 테스트 DB의 제한된 fault injection으로 데이터를 변형한다. 합성 F2는 교차 가족 경계 검증용이며 제품의 단일 가족 MVP 범위를 확대하는 것이 아니다.

- 실제 DB에서는 독립 연결 최소 2개와 각기 다른 actor 세션을 사용한다.
- 타임존 테스트는 애플리케이션의 서버 시계를 제어한다. 클라이언트 입력 시간만 변경해서 통과 처리하지 않는다.
- 계획된 고의 손상 또는 장애 테스트는 일반 개발/실제 환경에서 실행할 수 없도록 환경 guard를 둔다.
- 로그, 테스트 리포트, 스냅샷에는 인증 비밀·개인 회고 본문을 저장하지 않는다.

## 3. 공통 Test Oracle

정상 경제 명령 이후 및 모든 실패 명령 롤백 이후 독립 조회로 원장 상태를 판정한다. projection의 숫자만 비교하지 않는다.

### 3.1 FC 불변식

| Oracle | 검증 |
|---|---|
| O-FC-01 | 모든 FC journal posting 수 >=2, posting 델타 합 = 0, 이벤트 종류·계정·참조 적합 |
| O-FC-02 | 구성원 available, held 모두 0 이상 |
| O-FC-03 | 계정 projection = 해당 account에 대한 posting 누계 |
| O-FC-04 | wallet.held = ACTIVE hold 수량 합계; 참조 trade/cashout 상태와 일치 |
| O-FC-05 | Q = sum(구성원 available + held) = 총 MINT − 총 BURN |
| O-FC-06 | 계정·저널·hold·거래 family_id 일치; system 계정수와 account 유일 제약 |
| O-FC-07 | hold 소비 또는 반환 단 1회, 지급 요청당 BURN 1회, 원본 원장 변경/삭제 금지 |
| O-FC-08 | Action/VP/생활지원/용돈 기록이 FC 원장·준비금을 변경하지 않음 |

### 3.2 KRW 불변식

Q = 유통 FC, P = 실제 지급 기록이 존재하지만 아직 소각되지 않은 FC.
r = 100 KRW/FC.

| Oracle | 검증 |
|---|---|
| O-KR-01 | 모든 KRW journal posting 합 = 0, 관련 이벤트 및 참조 유일 |
| O-KR-02 | FREE/BACKED/CLAIMED/PAID 모두 0 이상 |
| O-KR-03 | BACKED + CLAIMED = r × (Q − P) |
| O-KR-04 | FREE + BACKED + CLAIMED + PAID = 순등록 준비금(FUND − FUND_REVERSAL) |
| O-KR-05 | CLAIMED = ACTIVE/UNCERTAIN claim의 예약 KRW 합계 |
| O-KR-06 | 지급 기록 요청당 1건, 지급 후 ACK 전에는 FC hold 유지 |
| O-KR-07 | PAID = 기록된 실제 지급 합계; 중복 PAY 없음 |
| O-KR-08 | 월 발행/신규 준비금, 개인·가족 지급 한도 및 예약 포함 검증 |

예외 지급액 불일치 등 정상 원장과 실제 현금 사실에 문제가 생긴 경우에는 오류를 숨기기 위해 원장 수식을 맞추지 않는다. 사고 기록과 FROZEN 상태, 예약/잠금 유지, 신규 명령 차단을 검증한다. 실제 금액 정산 정책은 승인된 범위 밖이므로 자동 재지급·자동 환불·임의 소각은 시험 성공 조건이 아니다.

### 3.3 상태·보안·감사 공통

- 상태 전이와 journal/posting/projection/hold/claim/월 집계/명령 영수증은 같은 트랜잭션에 있어야 한다.
- 실패·재시도는 원본 거래, 잔액, 준비금에 의도하지 않은 변화가 없어야 한다. 실패 감사기록은 정책에 따라 별도 비교한다.
- 정상 성공/실패에서 예상 HTTP 상태·오류 코드·관련 ref 및 idempotency 결과를 확인한다.
- 강제 정정/관리자 명령은 승인·actor·reason·시간·정책 버전이 기록되어야 한다.
- 교차 가족 또는 비공개 기록 요청은 데이터를 노출하지 않는다. 허용되지 않은 존재 정보까지 보호한다.

### 3.4 데이터베이스 검사 예시 (논리 SQL)

다음 스니펫은 목적을 표현한 것으로 실제 migration/쿼리 컬럼과 테스트 시점에 맞춰 구현한다.

```sql
-- journal 단위 0합 및 최소 2개 posting
SELECT j.id
FROM fc_journal j
LEFT JOIN fc_posting p ON p.journal_id = j.id AND p.family_id = j.family_id
GROUP BY j.id
HAVING COUNT(p.id) < 2 OR COALESCE(SUM(p.delta_fc), 0) <> 0;

-- 잔액 projection 대조
SELECT a.id
FROM fc_account a
LEFT JOIN fc_posting p ON p.account_id = a.id AND p.family_id = a.family_id
GROUP BY a.id, a.balance
HAVING a.balance <> COALESCE(SUM(p.delta_fc), 0);
```

정상 환경에서 두 결과 모두 0행이어야 한다. KRW도 같은 방식으로 별도 검사한다. 구현 시 FK는 가족 복합키, 의미 유일성, hold 연결 상태까지 검증한다.

## 4. 원장 정합성 테스트 (LED)

| ID | 계층/우선 | Given / When | Then |
|---|---|---|---|
| LED-01 | DB P0 | FX-01, 30,000원 FUND | FREE 30,000, SOURCE -30,000, FC 0, KRW 저널 1개·2기입, O-KR 전체 |
| LED-02 | DB/API P0 | FX-01 후 FUND, A 30 FC MINT | A available 30; FREE 27,000, BACKED 3,000; MINT+ALLOCATE 동일 트랜잭션; O-FC/KR |
| LED-03 | DB P0 | FX-02, 합의된 A→B 10 FC LOCK | A avail 20/held 10; B 30; Q90; 준비금 변화 0 |
| LED-04 | DB/API P0 | LED-03 완료 확인 | A avail20/held0, B40, C30, Q90; hold CONSUMED; TRANSFER 1건; 지급/발행량 변화 0 |
| LED-05 | DB/API P0 | LED-03 지급 전 취소 | A avail30/held0, B30, Q90; hold RELEASED; UNLOCK 1건, TRANSFER 0 |
| LED-06 | DB P0 | 합의된 역거래 제안 후 동일 절차 완료 | 원본 TRANSFER 보존; 별도 TRANSFER_REVERSAL 1건, 가족 총량 보존, 양측 동의 |
| LED-07 | DB P0 | 저널 1행, 델타 합 비영(예: -10/+9), 또는 0합이어도 kind와 맞지 않는 계정 기입을 테스트 트랜잭션으로 삽입 | 커밋 거절; 기입·projection 모두 롤백 |
| LED-08 | DB P0 | 음수 AVAILABLE/HELD 또는 잘못된 계정 종류·중복 wallet 시도 | 제약 거절; 원장/지갑 변화 없음 |
| LED-09 | DB P0 | 잘못된 근거 ID, 다른 가족 계정·journal·hold 연결 | FK/명령 거절; 교차 연결 0 |
| LED-10 | DB/API P0 | HOLD 종료 후 다른 키로 UNLOCK 또는 TRANSFER 재호출 | 상태/의미 유일성 거절; 종료 1회, 잔액 불변 |
| LED-11 | DB/API P0 | FX-04, 20 FC 신규 발행 후 별도 10 FC 시도 | 20 거절 MONTHLY_MINT_LIMIT; 10 성공; 월 합계 300, FREE0 |
| LED-12 | DB/API P0 | 준비금 미확보 1 FC 발행 시도; 동일 자녀 trial_grant 2회 | 각각 INSUFFICIENT_FUNDS 또는 중복 정책 거절; 추가 기입 없음 |
| LED-13 | DB P0 | 월 한도 내 원장에 검증자가 MINT 이후 ALLOCATE 전 오류를 유발 | MINT/ALLOCATE/projection/receipt 모두 원자 롤백 |
| LED-14 | DB/API P0 | 미배정 FREE의 확인된 오등록 1,000원 정정; BACKED나 이미 집행된 돈 정정 시도 | 승인된 FUND_REVERSAL만 1회; 원본 FUND 보존; FREE 범위 초과 및 원본 초과 거절, 신규 발행 한도 재증가 없음 |
| LED-15 | DB/OPS P0 | 월말 정상 잔액 Q90, BACKED9,000 | 다음 달 잔액·준비금 유지; 신규 발행 및 지급 월 카운터만 새로 계산 |
| LED-16 | DB/API P0 | Action 완료·동일 완료 중복 요청(같은/별도 key)·휴식·정정, 생활지원 300,000원, 기본 용돈 추가 | FC/KRW 준비금의 계정·원장 동일; VP만 의도대로 한 번 적립·정정; 벌점·청구 없음 |
| LED-17 | DB P0 | 원장 재생 계산과 projection 대조, 고의 불일치 fixture | 정확한 projection 일치 검증; 손상은 감지, 자동 회계 보정 금지 |
| LED-18 | DB P0 | 완료 journal/posting/정정 이력을 관리자 또는 서비스 역할로 UPDATE/DELETE 시도 | 직접 변경 거절; 불변 원본 보존 |

## 5. 동시성·멱등성·장애 테스트 (CON)

실제 PostgreSQL 독립 연결 및 동기화 barrier로 동일 상태에서 명령을 시작한다. 결과의 순서를 가정하지 않되 유일한 허용 최종 상태를 검증한다. 임의 sleep만으로 race를 재현하지 않는다.

| ID | 계층/우선 | Given / When | Then |
|---|---|---|---|
| CON-01 | DB/API P0 | A available30, 20 FC 거래 2건 동시 최종 LOCK | 정확히 1건 성공, 1건 거절; avail10 held20, hold 1개 |
| CON-02 | DB/API P0 | A available30, 거래 20 FC LOCK과 현금화 20 FC 신청 동시 | 최대 1건 성공, 다른 요청 거절; held≤30, O-FC/KR |
| CON-03 | API/DB P0 | 동일 actor/key/payload로 MINT 또는 LOCK 동시 및 순차 재시도 | 동일 resource/결과, journal·영수증 한 번, 잔액 한 번만 반영 |
| CON-04 | API P0 | 같은 idempotency key, 다른 quantityFc 또는 route/body | 409 IDEMPOTENCY_CONFLICT; 두 번째 상태/원장 변경 0 |
| CON-05 | DB/API P0 | 두 부모가 같은 APPROVED 출금 Claim 동시 요청 | 정확히 1 ACTIVE claim, RESERVE 1회, 다른 409 |
| CON-06 | DB/API P0 | 월 신규 290 FC에서 10 FC 두 번 동시 발행 | 최대 1건 성공; 총 신규 300, 준비금 비음수 |
| CON-07 | DB/API P0 | A의 당월 지급 사용 90 FC, 승인된 10 FC 출금 2건 동시 Claim (충분 FC 보유) | 1 Claim 성공, 예약 포함 한도 100; 다른 CHILD_PAYOUT_LIMIT |
| CON-08 | DB/API/UT P0 | 가족 지급 290 FC·유효 예약 포함, 가족 한도 초과 요청; 단위에서 개인/가족 한도 조건 독립 검증 | 총 사용량≤300, 개인≤100; 집계 경합 초과 승인 0 |
| CON-09 | DB/API P0 | LOCKED 거래의 이행 최종 확인과 취소 동시 (해당 단계 취소 허용) | COMPLETED 또는 CANCELLED 중 하나; hold 종료 이벤트 1개, 중복 이전/반환 없음 |
| CON-10 | DB/API P0 | PAID_PENDING_ACK 동일 요청 ACK를 서로 다른 key로 동시 호출 | BURN 1건·hold 1회 소비, 최종 COMPLETED |
| CON-11 | DB/API P0 | 결제 기록 PAY 중복 요청, 같은/서로 다른 key; 동일 Claim | payout_record·PAY 각 1건; 지급 월 카운터 1회 |
| CON-12 | DB/API P0 | LOCK 후 DB commit 직전 의도적 예외 | 모든 상태·원장·hold·receipt 롤백; 안전한 명령 재시도 가능 |
| CON-13 | API/DB P0 | 정상 MINT/TRANSFER/ACK 커밋 후 HTTP 응답 유실 | 영수증 조회/같은 key로 기존 결과 확인; 추가 기입 0; UI 완료 거짓 표시 없음 |
| CON-14 | DB/API P0 | 관리자 승인과 자녀 동의 철회가 경합 | 가족 락 순서에 맞는 상태만 허용; 철회 커밋 후 신규 발행/신규 교환 금지, 기존 지급 정리 별도 |
| CON-15 | DB P0 | 무작위 지갑/거래 요청으로 혼합 실행, 반복 seed 10개 | 모든 실행 후 O-FC/KR 및 권한 불변식; 음수·중복·교착 무한 대기 0 |
| CON-16 | DB/API P0 | 락 대기/데드락/네트워크 장애를 테스트 환경에서 주입 | 전체 롤백 또는 확정 결과 조회, 503/안전한 재시도; 물리 지급 자동 재시도 없음 |

한도 독립 테스트(CON-08)는 정상 제품 가족 3명의 개인 상한 합계가 가족 상한과 같은 점을 고려한다. 집계 로직에서 개인과 가족 조건을 각각 검증하고, 통합 fixture는 실제 정책 내 가능한 정상 이력으로 구성한다. 격리된 단위 fixture에서 비교식 경계를 별도로 검사하되 실제 운영 정책을 변경하지 않는다.

### 5.1 경쟁 테스트 구조 예시

```text
given: seed wallet available=30
prepare: independent session A, independent session B
both: wait(barrier)
release: send request A and B together
assert: count(success)==1
assert: count(expected_conflict)==1
assert: available==10, held==20
assert: journal delta, hold cardinality, Q, reserves, policy counters
```

정확한 race 반복은 테스트 실행 결과와 seed를 보관하고, 실패 시 타이밍을 재현 가능한 barrier·트랜잭션 로그로 분석한다.

## 6. 수동 현금화·지급 예외 테스트 (PAY)

정상 시스템은 실제 현금을 자동 전달하지 않는다. PAID는 담당 부모가 전달 사실을 기록한 상태이며 ACK는 자녀의 수령 확인이다. 테스트의 현금 지급 역할은 모두 합성 이벤트 또는 가상 수동 체크로 수행한다.

| ID | 계층/우선 | Given / When | Then |
|---|---|---|---|
| PAY-01 | API/DB P0 | FX-02 A 30 FC, 20 FC 신청 | A avail10/held20, REQUESTED; 예비 한도 검사; KRW 변화 없음 |
| PAY-02 | API/DB P0 | REQUESTED 승인/반려 및 지급 전 취소 | 승인 시 hold 유지; 반려/취소 시 UNLOCK 단 1회, 원인 기록 |
| PAY-03 | API/DB P0 | 20 FC approved, 당일 Claim | BACKED -2,000, CLAIMED +2,000, claim ACTIVE, 지급 월 예약 +20 |
| PAY-04 | API/DB P0 | 정상 Claim 이후 2,000원 지급 기록 | PAID_PENDING_ACK, CLAIMED 감소 2,000, PAID +2,000, P+20; FC 여전히 HELD, 지급 한도 집계 20 |
| PAY-05 | API/DB P0 | PAY-04 자녀 본인 ACK | BURN20, Q와 P 각각 20 감소, KRW 추가 변화 없음, hold CONSUMED |
| PAY-06 | API/DB P0 | 미지급 확인 전 Claim 취소·잠금 해제 요청 | 거절, claim 및 hold 유지; 단순 REJECT/CANCEL 금지 |
| PAY-07 | API/DB P0 | 승인 후 부모 이외 사용자의 Claim/지급 시도, 잘못된 담당자 | 권한 오류, 금전 상태·전표 변화 없음 |
| PAY-08 | API/DB P0 | 실제 지급했는지 알 수 없는 오류/응답 단절 | UNCERTAIN 또는 미해결 CLAIMED 유지; 지급 재시도·자동 만료·예약 해제 금지 |
| PAY-09 | API/DB P0 | 독립 확인자가 실제 미지급을 확인 | RELEASE, CLAIMED→BACKED, 월 예약 반환, 상태 APPROVED, FC HOLD 유지 |
| PAY-10 | API/DB P0 | 불확실 Claim이 실제 지급된 것으로 확인 | PAY 1건, 실제 일자 기록, P+q, PAID_PENDING_ACK; 신규 지급 없음 |
| PAY-11 | API/DB P0 | PAID_PENDING_ACK 자녀 이의 제기 | DISPUTED, 지급 기록·HELD 보존; BURN/해제/재지급 자동 수행 금지 |
| PAY-12 | API/DB P0 | 수령 이의가 중재되었고 자녀가 실제 수령 확인 | ACK+BURN 1회만; 원본 PAY 기록 보존 |
| PAY-13 | API/DB P0 | 지급 기록 이후 단순 CANCEL/UNLOCK 및 새 Claim 시도 | 거절, 원장·지급/잠금 유지 |
| PAY-14 | API/DB P0 | q=30인데 실제 지급 금액 불일치 신고 | payout_incident에 사실 기록, FROZEN, 기존 FC hold/예약 보존; 임의 PAY/BURN/차감 금지 |
| PAY-15 | API/DB P0 | 2027-01-31 Claim, 다음 날 새로운 물리 지급 시도 | CLAIM_DATE_EXPIRED; 미확정 예약 자동 반환 금지 |
| PAY-16 | API/DB P0 | PAY-15 독립 미지급 확인 후 2월 새 Claim | 1월 예약 해제, 2월 한도·재원 재검증·예약, 잔액 보존 |
| PAY-17 | API/DB P0 | 1월 31일 실제 지급, 2월 1일 기록 | 증빙 확인 시 실제 지급 월 1월, 중복 지급 금지; ACK 월에 재집계하지 않음 |
| PAY-18 | API/DB P0 | Claim 예약 월과 실제 확인된 지급 월이 다름 | 정확한 실제 지급 금액·일자 기록 및 예외 감사, FROZEN; 위반 사실 누락/날짜 변경 금지 |
| PAY-19 | API/DB P0 | 부모의 자체 현금화 신청, 0/음수/소수 FC 및 100 FC 초과 요청 | 검증 거절; 상태·재원 변화 0 |
| PAY-20 | API/DB P0 | 자녀 철회 후 신규 신청과 이미 실제 지급된 출금 ACK | 신규 거래/출금 차단; 기존 지급 안전 정리·본인 ACK는 제한 허용 |
| PAY-21 | OPS/E2E P0 | 담당자 두 명의 접근·물리 지급 전 확인 절차·수령 확인 대조 훈련 | 담당자 1명 확인, 지급 불확실 시 중단·책임자 대조, 앱이 현금 전달 자체 exactly-once를 보장한다고 표시하지 않음 |
| PAY-22 | API/DB P0 | 실제 지급이 기록되지 않은 CLAIMED에서 ACK 강제 | 상태 오류, PAY 없이 BURN 불가 |

## 7. 보안·개인정보·가족 보호 테스트 (SEC)

보안 테스트는 승인된 격리 테스트 환경에서만 수행한다. 실제 서비스에 대한 공격이나 실제 아이의 정보를 사용하지 않는다.

| ID | 계층/우선 | Given / When | Then |
|---|---|---|---|
| SEC-01 | API P0 | 로그인 없이 지갑/거래/관리 API 요청 | 401 또는 사전 정의된 인증 응답, 데이터 미노출 |
| SEC-02 | DB/API P0 | F1 자녀가 F2 wallet/trade/cashout ID 요청·수정 | 404/권한 거절, 교차 가족 데이터·존재 정보 미노출, 원장 불변 |
| SEC-03 | DB/API P0 | 자녀가 관리자 FUND/MINT/상태변경 API 호출, role body 위조 | 403/거절, server actor/role 검증, 기록 변경 0 |
| SEC-04 | API P0 | 자녀가 다른 구성원 지갑·동의·수령확인 대리 제출 | 거절, 대상 원장·동의 상태 불변 |
| SEC-05 | API/DB P0 | INVITED/U 미동의 상태에서 실천 기록·발행·교환 | 차단, 설명·문의 및 동의 경로만 허용 |
| SEC-06 | API/DB P0 | 자녀 거래에서 동의 누락, 거래 당사자인 부모의 자기 검토, 독립 부모 부재 | LOCK/TRANSFER 불가; 거래 보류, 강제 승인 없음 |
| SEC-07 | API/DB P0 | 거래 조건 변경 후 이전 revision의 동의·검토를 재사용 | STATE/VERSION_CONFLICT 또는 신규 제안 요구, 이전 동의 무효 |
| SEC-08 | API P0 | 식사·교육·기본 가사·사과·예배·성적을 거래/FC 보상으로 요청 | 구조화 정책 및 부모 검토로 거절 또는 보류; 신규 원장 0 |
| SEC-09 | DB/API P0 | 가족 구성원의 비공개 회고를 부모 관리자 포함 타인이 열람 | 비공개 기록 미노출; 명시적 share grant 없는 조회 차단 |
| SEC-10 | DB/API P0 | share grant 유효 후 철회; 이전 화면·API·캐시 재요청 | 철회 후 기존 공유 조회 차단, PWA 민감 응답 캐시 없음 |
| SEC-11 | DB P0 | 일반 인증 DB role에서 원장 직접 INSERT/UPDATE/DELETE 및 보호 함수 권한 탐색 | 직접 쓰기 또는 권한 우회 실패; 좁은 명령 권한만 허용 |
| SEC-12 | DB/API P0 | API 우회하여 공급자 DB 인터페이스/RLS 조회 시도 | 가족·소유자·공유 범위에 따른 동일 데이터 격리; 관리자 비밀 미노출 |
| SEC-13 | API/E2E P0 | 초대 토큰 만료·재사용·회수, 비승인 구성원 가입 | 1회성·만료·회수 적용; 원문 토큰 로그 없음 |
| SEC-14 | API/E2E P0 | 세션 위조/만료/로그아웃, 이후 민감 요청 재실행 | 인증 거절, 기존 UI 민감 정보 잔존 최소화 |
| SEC-15 | API P0 | CSRF/교차 출처 쓰기 요청(세션 쿠키 사용 시), rate-limit 경계 | 정책상 미승인 origin/요청 제한; 정당한 동일 출처 명령 정상 |
| SEC-16 | API P0 | 음수/소수/NaN/정수 안전범위 초과/초장문/잘못된 enum·ID 입력 | INVALID_INPUT 또는 규정 오류; 금전 상태 무변경, stack trace 미노출 |
| SEC-17 | API/DB P0 | 중복 key 기존 성공 후 동의·권한 철회 상태에서 응답 재조회 | 재응답도 권한 재검증. 다른 사람·철회 범위의 민감 정보 미노출 |
| SEC-18 | E2E/OPS P0 | 브라우저 번들·로그·네트워크·백업·내보내기 검사 | 관리자 비밀, 토큰, 은행 계좌, 사적 회고 본문 등이 허용 범위 밖으로 노출되지 않음 |
| SEC-19 | API/E2E P0 | VP→FC, 양육비 감액, 실패 벌점, 부모 현금화, 순위 경로 탐색 | 기능·API 없음 또는 거절; 인격·신앙·기본 지원 조건화 없음 |
| SEC-20 | API/E2E P0 | 계정 데이터 내보내기/중단 요청, 다른 사람의 회고가 포함된 내보내기 | 본인/합의 범위만, 신규 참여 중단 후 잔액·안전 정리 보호 |

SEC-08은 자유서술 문장을 자동으로 완전 해석한다고 가정하지 않는다. 허용 카테고리와 금지 분류를 서버에서 확인하고, 잘못 분류되거나 판단이 어려운 내용은 부모 독립 검토에서 거절·보류해야 한다. 자연어 필터가 완전한 보호 장치라고 주장하지 않는다.

## 8. 운영·복구·회귀 테스트 (OPS / UX)

| ID | 계층/우선 | Given / When | Then |
|---|---|---|---|
| OPS-01 | DB/OPS P0 | 모든 정상 fixture 원장 전체 검증 | reconciliation PASS, 모든 O-FC/KR 일치 |
| OPS-02 | DB/OPS P0 | 제한된 테스트 환경에서 projection 또는 hold/참조 불일치 주입 | 검출·FROZEN, 신규 발행·거래·Claim 차단, 실제 지급 기록/대조/ACK만 제한 허용 |
| OPS-03 | OPS/API P0 | FROZEN 상태에서 원인 미해결 또는 독립 검토 부재로 RESUME | 거절; 자동 보정 없음 |
| OPS-04 | OPS/API P0 | 승인된 정정·독립 검토 후 재검증 통과 | 근거와 감사 이벤트 기록 후 제한적으로 정상화 |
| OPS-05 | OPS P0 | 이전 스냅샷 복원 뒤 원장에 없는 가상 실제 지급 사실 발견 | 운영 동결, 실제 지급 대조 전 자동 지급 금지, 누락 이력 확인 |
| OPS-06 | OPS P0 | 백업·복원 검증, 비공개 백업 및 제한 접근 | 복원된 원장 검증, RPO/RTO 측정 기록, 민감 정보 보호 |
| UX-01 | E2E P0 | 자녀가 오늘의 Action 완료·휴식·정정, 부모도 본인 기록 | VP 정확, 기본 지원·FC 불변, 정정은 벌점으로 표시하지 않음 |
| UX-02 | E2E P0 | FC 지갑 → 가족 거래 → 양측 합의 → 부모 검토 → 잠금 → 이행 완료 | 상태 UX와 실제 DB 일치, 완료 전 지급/이전 표시 금지 |
| UX-03 | E2E P0 | 신청·승인·지급·수령 확인 전체 및 응답 유실/중복 클릭 | 한 번만 처리, 불확실하면 조회/중재 안내, 가용/잠금 별도 표시 |
| UX-04 | E2E P0 | 3자녀 프로필/성장 화면·가족헌법·신앙 회고 | 순위·강제 점수·생활비 차감 없음; 개인 기록 권한 준수 |
| UX-05 | E2E P1 | 360px 이상 모바일, 태블릿, 키보드, 색상 없이 상태 확인 | 핵심 흐름 사용 가능·읽기 쉬움; 금액 및 상태 명확 |
| UX-06 | 통합/E2E P1 | 가족 5인 동시 대표 조회·화면 로딩, 네트워크 오류 | 조회 1초·주요 화면 2초 목표 측정; 실패 시 상태 표시 및 정합성 우선 |

## 9. 정상 원장 회귀 Golden Scenario

이 표는 DATA_CONTRACT v1.0의 합성 예시에 대응한다. 모든 단계에서 저널 0합·projection·hold·Q/P·준비금 식을 검사한다.

| 단계 | 사건 | A avail/held | B avail | C avail | Q | P | FREE | BACKED | CLAIMED | PAID |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | FUND 30,000원 | 0/0 | 0 | 0 | 0 | 0 | 30000 | 0 | 0 | 0 |
| 2 | 각 30 FC 발행 | 30/0 | 30 | 30 | 90 | 0 | 21000 | 9000 | 0 | 0 |
| 3 | A→B 10 FC 잠금 | 20/10 | 30 | 30 | 90 | 0 | 21000 | 9000 | 0 | 0 |
| 4 | 거래 완료 | 20/0 | 40 | 30 | 90 | 0 | 21000 | 9000 | 0 | 0 |
| 5 | A 20 FC 현금화 신청 | 0/20 | 40 | 30 | 90 | 0 | 21000 | 9000 | 0 | 0 |
| 6 | Claim | 0/20 | 40 | 30 | 90 | 0 | 21000 | 7000 | 2000 | 0 |
| 7 | 2,000원 지급 기록 | 0/20 | 40 | 30 | 90 | 20 | 21000 | 7000 | 0 | 2000 |
| 8 | 수령 확인 및 소각 | 0/0 | 40 | 30 | 70 | 0 | 21000 | 7000 | 0 | 2000 |

최종 검증: 누적 발행 90, 소각 20, 유통 70, A 지급 20(2,000원), 가족 지급 20, 발행 잔여 210, 개인 지급 잔여 80, 가족 지급 잔여 280. 
미배정 21,000원 + 미지급 7,000원 + 지급 2,000원 = 30,000원.

## 10. Model-based / Property-based 테스트 제안

도메인 독립 reference model을 구현하여 실제 DB 결과와 비교한다. 모델은 애플리케이션 구현의 계산 함수나 DB projection을 재사용하지 않는다.

- 초기 0잔액, 유효한 FUND/MINT/LOCK/UNLOCK/TRANSFER/RESERVE/RELEASE/PAY/BURN 명령을 생성한다.
- 유효하지 않은 상태 전이, 중복 요청, 한도 초과, 정수 범위 외 수량, 철회된 사용자, 잘못된 family를 일정 비율 섞는다.
- 각 명령 성공 시 예상 원장 변화와 상태를 비교하고 거절 시 경제 상태에 변화가 없어야 한다.
- 최소 제안: UT 생성 100 seed × 100 명령; DB 통합 10 seed × 50 명령; 경합 테스트는 각 핵심 race 20회. 실제 실행 가능 시간에 맞추되 감소 이유를 기록한다.
- 실패한 seed, 명령 순서, 예상/실제 차이를 리포트에 보관한다. 생성 테스트 성공은 물리 지급의 진실성 또는 모든 보안 취약점 부재를 증명하지 않는다.

## 11. 추적성 매트릭스

### 11.1 PRD TC-01~TC-20

| PRD 테스트 | TDD 대응 |
|---|---|
| TC-01 | SEC-05, CON-14 |
| TC-02 | SEC-02, SEC-12, LED-09 |
| TC-03 | SEC-09, SEC-10 |
| TC-04 | UX-01, CON-03, LED-16 |
| TC-05 | LED-16, UX-01 |
| TC-06 | SEC-19, LED-16 |
| TC-07 | LED-11, CON-06 |
| TC-08 | LED-12, LED-13 |
| TC-09 | CON-01, CON-02, CON-15 |
| TC-10 | LED-05, CON-09, PAY-02 |
| TC-11 | PAY-19, SEC-19 |
| TC-12 | PAY-01~05, Golden Scenario |
| TC-13 | CON-07, CON-08, PAY-03 |
| TC-14 | CON-05, CON-10, CON-11 |
| TC-15 | PAY-06, PAY-08~14 |
| TC-16 | LED-15, PAY-15~18 |
| TC-17 | LED-16 |
| TC-18 | SEC-08, SEC-19, UX-04 |
| TC-19 | PAY-20, SEC-20 |
| TC-20 | LED-01~18, OPS-01 |

### 11.2 DATA_CONTRACT DC-01~DC-20

| Data Contract 테스트 | TDD 대응 |
|---|---|
| DC-01 | LED-07, LED-13, OPS-01 |
| DC-02 | CON-01, CON-02 |
| DC-03 | CON-03, CON-04, CON-13 |
| DC-04 | CON-10, CON-11 |
| DC-05 | LED-11, LED-12, CON-06 |
| DC-06 | SEC-06, SEC-07 |
| DC-07 | SEC-02, SEC-03, SEC-11, SEC-12 |
| DC-08 | CON-05 |
| DC-09 | PAY-03~05, Golden Scenario |
| DC-10 | PAY-06, PAY-08 |
| DC-11 | CON-10, PAY-13, PAY-22 |
| DC-12 | CON-07, CON-08 |
| DC-13 | PAY-15~18 |
| DC-14 | PAY-09 |
| DC-15 | CON-09, LED-10 |
| DC-16 | OPS-02, OPS-05, OPS-06 |
| DC-17 | LED-16, SEC-19 |
| DC-18 | CON-14, PAY-20, SEC-20 |
| DC-19 | SEC-09, SEC-10 |
| DC-20 | Golden Scenario, OPS-01, Model-based |

## 12. 테스트 구현 및 CI 구조 제안

```text
tests/
  unit/
    policies.spec.ts
    state-machines.spec.ts
    ledger-reference-model.spec.ts
  integration/
    db-ledger.spec.ts
    db-constraints.spec.ts
    db-race.spec.ts
    api-cashout.spec.ts
    api-idempotency.spec.ts
    api-security.spec.ts
  e2e/
    child-action.spec.ts
    family-trade.spec.ts
    cashout.spec.ts
    privacy.spec.ts
  fixtures/
    synthetic-family.ts
    economy.ts
  ops/
    reconciliation.md
    restore-drill.md
    payout-uncertainty-drill.md
  results/
    test-summary.json
    evidence/
```

CI 작업 순서 (실제 워크플로 및 구체 명령은 구현 시 추가):

1. lint/typecheck/static checks
2. unit 및 reference model
3. 깨끗한 PostgreSQL에 migration 적용
4. DB 제약·원장·경쟁·RLS 테스트
5. API 통합·인증·권한·상태 테스트
6. Playwright E2E
7. 테스트 리포트·실패 seed·감사 증거 최소화 저장
8. 배포 이전 별도 backup/restore, 지급 불확실 훈련 및 수동 보안 점검

CI에서 실제 환경 URL·실제 API key·실제 금융 경로를 테스트 대상으로 사용하면 빌드를 중단한다. 정합성 검증을 통과하지 못한 구현을 자동 배포하지 않는다.

### 12.1 리포트 계약

| 필드 | 예시 |
|---|---|
| testId | CON-01 |
| baseline | PRD/SDD/DATA_CONTRACT v1.0 |
| commitSha / migrationVersion | 실행 시 기록 |
| environment / seed | isolated PostgreSQL, 합성 seed |
| result | PASS / FAIL / BLOCKED / NOT_RUN |
| expected / observed | 수치 및 상태, 민감내용 제외 |
| evidence | 실행 로그·SQL 대조 결과·요약 |
| failureCategory | LOGIC / RACE / SECURITY / ENVIRONMENT / SPEC_GAP |
| severity | P0/P1/P2 |

검증되지 않은 항목을 PASS로 표시하지 않는다. 실행 실패·환경 미구축·스펙 충돌은 각각 구분한다.

## 13. 출시 판정 기준 및 중단 조건

### Gate A — 설계/테스트 계약 승인 (2026-12-25 완료)

- [x] 기존 기준선과 TDD 연결·테스트 범위 승인.
- [x] 원장 Oracle, Golden Scenario, 권한·개인정보 기준 승인.
- [x] 경합 반복/seed, 실DB 환경, fault injection 안전 범위 승인.
- [x] 물리 지급 예외·백업 복원 및 운영 중단 조건 승인.

### Gate B — 구현 검증 (실제 가족 데이터 사용 전)

- [ ] 모든 P0 테스트 PASS. NOT_RUN/BLOCKED/FAIL P0 0건.
- [ ] LED/CON/PAY/SEC/OPS 핵심 시나리오와 Golden Scenario 통과.
- [ ] 의미 유일성, 원장 불변식, 교차 가족 접근 차단, 준비금/월 한도 오류 0건.
- [ ] 실제 PostgreSQL 통합 및 경쟁 검증 완료; unit만으로 대체하지 않음.
- [ ] 보안 구성·비밀 관리·권한·RLS·백업 경로 독립 검토 완료.
- [ ] 물리 지급 불확실 및 백업 복원 훈련 완료; 실제 송금 없이 가상 훈련.
- [ ] P1 미통과 시 영향 및 보완 계획 승인; P0 완화/우회 금지.

### Gate C — 가족 시범 운영 (2주)

- [ ] 가족 구성원별 참여 동의와 기록 공개 범위 확인.
- [ ] 교육용 실제 재원 확보 및 담당 부모 지정.
- [ ] 최초 체험 발행 여부 및 합의된 Action 확정.
- [ ] 아이가 쉽게 중단·질문·이의 제기를 할 수 있는지 확인.
- [ ] 운영 중단 및 사적 정보 보호 원칙 안내, 매주 회고.

### 즉시 운영 중단

- 원장/준비금 불일치, 이중 지급·이중 소각, 음수 잔액 또는 승인 없는 발행.
- 다른 가족/타인 사적 회고 노출 및 관리자 비밀 유출.
- 물리 지급 금액 불일치 또는 실제 지급 여부를 확인할 수 없는 사건.
- 점수·거래가 가족의 안전과 기본 지원을 위협하거나 부담을 유발하는 경우.

신규 경제 명령을 중단하고 사실 기록·독립 대조·해결 후 재검증한다. 자녀를 비난하거나 FC를 몰수하고 기본 지원을 제한하는 방식으로 문제를 해결하지 않는다.

## 14. 승인 및 실행 상태

- 문서 현재 상태: v1.0.0 승인 / NOT_RUN.
- 실제 코드, DDL, CI·배포, 통합 테스트, 보안 검증은 아직 미구현/미실행.
- 테스트 반복 횟수, CI 환경 및 RPO/RTO 측정 계획은 승인된 테스트 설계 기준이다. 실제 구현 환경·실행 결과와 차이가 나면 영향 분석 및 재승인을 수행한다.
- 실제 아이들의 참여, 실제 FC 발행, 실제 현금 지급은 후속 운영 게이트 이전에 수행하지 않는다.
- 요구사항이나 설계 문서에 정의되지 않은 실제 지급액 불일치의 정산 방식 등은 별도 변경 승인 없이 구현하지 않는다.
