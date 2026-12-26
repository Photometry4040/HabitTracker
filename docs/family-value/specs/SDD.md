---
title: Family Value — Software Design Description
version: 1.0.0
date: 2026-12-25
status: 기획 승인 · Phase 1.1 기술 기준선
approved_at: 2026-12-25
baseline: INTENT v1.0.0 / FAMILY_CONSTITUTION v1.0.0 / PRD v1.0.0
companion: DATA_CONTRACT.md v1.0.0
---

# Family Value — SDD

## 0. 설계 상태

Phase 0의 여섯 가지 기획 승인 기준을 변경하지 않는다. 2026-12-25 기획자가 PRD·SDD·DATA_CONTRACT v1.0을 승인했다. 본 SDD는 기술 기준선이며 변경은 영향 분석과 재승인을 거친다. 구현 및 검증 완료는 별도다. 실제 가족의 참여 동의, 준비금 확보, 보안 검증 이전에는 실제 기록이나 FC를 사용하지 않는다.

본 문서는 구현 기술, 서버 권한, 원장, 동시성, 수동 지급, 장애 복구를 정의한다. 구체 데이터·API 계약은 DATA_CONTRACT.md를 따른다.

## 1. 기술 결정 기록

| ADR | 승인된 설계 결정 | 선택 이유 | 배제/보류 |
|---|---|---|---|
| ADR-01 | TypeScript/React 기반 Next.js 모듈형 모놀리스 + 모바일 우선 PWA | UI와 서버 BFF를 하나의 프로젝트에서 관리 | 마이크로서비스, 네이티브 앱 |
| ADR-02 | PostgreSQL, Supabase 관리형 PostgreSQL/Auth 후보 | 관계형 제약·트랜잭션을 이용한 원장 정합성 | NoSQL 잔액 카운터, 브라우저 로컬 저장을 원장으로 사용 |
| ADR-03 | 서버의 좁은 명령 API + DB 트랜잭션 | 클라이언트 조작 방지, 단일 쓰기 경로 | 클라이언트 직접 잔액 변경 |
| ADR-04 | FC 복식 기입 + 별도 KRW 재원 원장 | 전송 총량 보존, 추적·검증 가능 | 단일 balance 필드, 토큰/블록체인 |
| ADR-05 | 가족 단위 직렬화 락 | 5인 환경에서 간결한 동시성·월별 한도 제어 | 분산 락, 메시지 브로커 |
| ADR-06 | 현금 지급 담당자 처리권 + 수령 확인 후 소각 | 물리 지급과 DB 커밋의 비원자성 대응 | 자동 송금 및 무조건 재시도 |
| ADR-07 | 비공개 개별 인증, RLS 방어층; 서버 권한 재검증 | 미성년자 데이터 최소 노출, 가족 경계 | 공개 회원가입·공용 계정 |
| ADR-08 | Vitest 단위, 실제 PostgreSQL 통합, Playwright E2E | 원장 도메인·DB 경합·UI 검증 분리 | 모의 저장소 테스트만으로 완료 판단 |

관리형 인증의 아동 계정 제공 방식, 비공개 배포 환경, 백업 기능과 비용은 실제 제품 및 가족의 개인정보 선택에 맞춰 확인 후 확정한다. 외부 계정 연결·결제는 범위 밖이다. 현 단계에서 제품별 세부 기능이나 배포 비용을 검증하지 않았다.

## 2. 시스템 컨텍스트와 배포 경계

```mermaid
flowchart TB
    U[부모·자녀의 개별 브라우저]
    A[개별 인증 서비스]
    B[비공개 Web App / BFF]
    C[권한 및 명령 검증 계층]
    D[PostgreSQL 트랜잭션 및 RLS]
    E[FC 원장 및 잠금]
    F[KRW 준비금 원장]
    G[VP 및 Action 기록]
    H[회고·생활지원 장부]
    M[관리자 실제 현금 수동 지급]
    U -->|HTTPS| B
    U --> A
    B -->|자격 증명 검증| A
    B --> C --> D
    D --> E
    D --> F
    D --> G
    D --> H
    M -->|담당 부모가 지급 사실 기록| B
```

- 외부 노출: 로그인과 비공개 구성원 안내만. 데이터·관리 화면은 인증과 가족 권한 필요.
- 브라우저는 명령, 조회 UI를 제공할 뿐 원장 권위(Source of Truth)가 아니다.
- PWA 캐시는 앱 정적 자산만 대상으로 한다. 로그인 후 지갑·회고·개인 API 응답 저장 금지. 오프라인 금전 거래 금지.
- 개발·시범 운영·실제 운영 분리. 개발에는 합성 데이터만 사용.
- 앱의 FC는 외부로 통용되지 않는 내부 모의 경제 단위다. KRW 준비금은 부모가 확인한 예산 기록이며 은행 잔고를 직접 증명하지 않는다.

## 3. 애플리케이션 모듈

| 모듈 | 소유 데이터 | 주요 책임 |
|---|---|---|
| Identity/Family | Family, Member, Consent, ShareGrant | 친족·역할·동의·권한·공개 범위 |
| Action/VP | ActionDefinition, ActionLog, VPEntry | 자기실천·목표 버전·기록 정정 |
| Wallet/Ledger | FCWallet, FCAccount, FCJournal, FCPosting, FCHold | 잔액·이체·잠금·소각·검증 |
| Trade | FCTrade, TradeConsent | 선택적 교환·선물·상호 합의 및 검토 |
| Redemption | CashOutRequest, PayoutClaim | 현금화·담당자 처리권·수령 확인 |
| Treasury | FCPolicy, BudgetPeriod, KRWJournal, KRWPosting | 배정 예산·발행·준비금·지급 한도 |
| FamilySupport | SupportExpense, AllowanceEntry | 양육 지원·용돈 기록 독립 유지 |
| Review | Review | 본인 회고·선택 공유·개선 제안 |
| Audit/Ops | CommandReceipt, AuditEvent, ReconciliationRun | 멱등성·감사·중단·복구·정합성 |

모듈 간 쓰기 요청은 공개된 도메인 명령을 통해서만 처리한다. VP 모듈에는 FC 발행·환전 기능이 없으며 지원 비용의 등록/수정은 두 원장에 접근하지 않는다.

## 4. FC 원장 (Ledger) 설계

### 4.1 복식 기입

잔액을 직접 덮어쓰지 않는다. 하나의 저널은 2개 이상의 부호 있는 기입(posting)으로 이루어진다. 모든 저널의 FC 합계가 0이어야 커밋된다.

| 계정 유형 | 역할 | 허용 잔액 |
|---|---|---|
| MEMBER_AVAILABLE | 해당 구성원의 즉시 사용 가능 FC | >= 0 |
| MEMBER_HELD | 합의 거래·현금화에 잠긴 FC | >= 0 |
| ISSUANCE | 가족 신규 발행 상대 계정 | <= 0 |
| RETIRED | 현금화 후 소각된 FC 누계 계정 | >= 0 |

시스템 계정은 구성원 지갑으로 표시하지 않는다. 구성원별 AVAILABLE, HELD 계정을 각각 하나만 생성하며 가족별 ISSUANCE, RETIRED 계정은 각각 하나만 존재한다.

| FC 이벤트 | 감소 기입 | 증가 기입 | FC 총유통량 |
|---|---|---|---|
| MINT | ISSUANCE -q | 수취자 AVAILABLE +q | +q |
| LOCK | 지급자 AVAILABLE -q | 지급자 HELD +q | 0 |
| UNLOCK | 지급자 HELD -q | 지급자 AVAILABLE +q | 0 |
| TRANSFER | 지급자 HELD -q | 상대 AVAILABLE +q | 0 |
| BURN | 신청자 HELD -q | RETIRED +q | -q |
| TRANSFER_REVERSAL | 원수취자 HELD -q | 원송금자 AVAILABLE +q | 0 |

모든 q는 양의 정수 FC다. TRANSFER_REVERSAL은 완료 거래에 대한 양측 신규 동의와 검토, 잔액 잠금 후 실제 반대 전송으로 수행하며 원본을 변경하지 않는다. 시범 버전의 잘못된 발행/소각은 임의 역분개하지 않고 운영자가 이슈를 등록해 발행·지급 정지 및 별도 조정안을 가족과 검토한다. 실제 지급 기록은 삭제하지 않는다.

### 4.2 원장 불변식 (Invariant)

| ID | 조건 |
|---|---|
| INV-FC-01 | 각 FC 저널의 posting 합계 = 0 |
| INV-FC-02 | 모든 구성원의 available >= 0, held >= 0 |
| INV-FC-03 | held = 해당 지갑 ACTIVE hold 수량 합계 |
| INV-FC-04 | circulating = Σ(available + held) = 누적 MINT − 누적 BURN |
| INV-FC-05 | 모든 posting의 계정과 저널은 동일 family_id, 동일 FC 원장 |
| INV-FC-06 | hold 소비/반환은 정확히 한 번, 근거 trade 또는 cashout ID와 연결 |
| INV-FC-07 | 완료 저널·posting은 변경/삭제되지 않고 정정 근거 추적 가능 |
| INV-FC-08 | VP 및 생활지원 데이터에서 FC 원장 명령을 자동 호출하지 않음 |

읽기 성능용 FCAccount.balance는 원장에서 재생성 가능한 projection이다. 저널·posting·projection·hold는 반드시 동일 트랜잭션에서 갱신한다. projection은 원장과 불일치하면 원장이 권위이며 자동 지급·발행을 중단한다.

## 5. KRW 준비금 보조 원장

### 5.1 준비금이 필요한 이유

FC 발행 시 원화에 대응되는 부모의 실제 교육 예산이 마련되어야 한다. 현금 지급 전에는 FC가 순환하므로 가용 준비금·이미 배정된 재원·지급 처리권으로 잡힌 재원을 구분해야 한다.

| 계정 | 뜻 | 정상 잔액 |
|---|---|---|
| FUND_SOURCE | 확인된 부모 예산 등록의 상대계정 | <= 0 |
| FREE | 미발행·미배정 교육 예산 | >= 0 |
| BACKED | 발행 FC의 미지급 재원 (미청구/신청은 포함, 지급 처리권 제외) | >= 0 |
| CLAIMED | 특정 지급 처리권으로 예약한 준비금 | >= 0 |
| PAID | 실제 현금 지급 기록 누계 | >= 0 |

### 5.2 KRW 원장 이벤트 예시

| 이벤트 | 감소 | 증가 | 연결 명령 |
|---|---|---|---|
| FUND | FUND_SOURCE -w | FREE +w | 관리자 준비금 등록 |
| ALLOCATE | FREE -w | BACKED +w | MINT q, w=100q |
| RESERVE | BACKED -w | CLAIMED +w | 지급 처리권 획득 |
| RELEASE | CLAIMED -w | BACKED +w | 물리적 미지급이 확인된 지급 처리권 종료 |
| PAY | CLAIMED -w | PAID +w | 실제 지급 사실 기록 |
| FUND_REVERSAL | FREE -w | FUND_SOURCE +w | 미배정 예산 오등록 정정: 증빙 및 별도 검토 |

모든 w는 양의 정수 KRW다. FUND_REVERSAL은 미배정 FREE 범위 내에서만 명시 승인 후 원본 FUND에 연결되고, 신규 월 발행 한도를 재증가시키지 않는다. 현금 지급된 PAID는 단순 반대 분개로 취소하지 않는다. MVP에서 실제 환불 처리는 범위 밖이다.

### 5.3 준비금 정합성

Q = 총 유통 FC, P = 실제 지급이 기록되었으나 아직 소각되지 않은 FC, r = 100 KRW/FC.

- INV-KRW-01: 각 KRW 저널의 posting 합계 = 0.
- INV-KRW-02: FREE, BACKED, CLAIMED, PAID 잔액은 음수 불가.
- INV-KRW-03: BACKED + CLAIMED = r × (Q − P).
- INV-KRW-04: FREE + BACKED + CLAIMED + PAID = 순등록 준비금 (FUND − FUND_REVERSAL).
- INV-KRW-05: CLAIMED = 처리권이 유효하거나 지급 불확실한 요청의 예약 KRW 합계.
- INV-KRW-06: 현금 지급 기록은 요청당 1건; 지급 후 소각 전까지 해당 FC는 HELD 유지.
- INV-KRW-07: PAID = 기록된 실제 지급 KRW의 합계.
- INV-KRW-08: 발행 금액은 월 300 FC 및 대응 30,000원 예산 상한 내. 이전 달 FREE는 이월 가능하지만 신규 발행 상한을 늘리지 않는다.

예: 현금 3,000원 지급 후 FC 30개가 아직 소각되지 않았다면 Q는 그대로지만 P가 30 증가하고 BACKED+CLAIMED는 3,000원 감소한다. 수령 확인 후 Q와 P가 함께 30 감소하므로 준비금 등식은 계속 성립한다.

### 5.4 월별 한도·이월

- 토큰 발행 월: 원장 MINT 커밋 시점의 Asia/Seoul 월.
- FUND 월별 신규 등록 상한: 30,000원 (승인된 설계 기준; 미배정 예산 이월 가능). 기존 준비금의 재등록/중복 등록을 허용하지 않는다.
- 지급 월: 실제 물리 지급일의 Asia/Seoul 월. 당일 지급 처리권(Claim)을 발급하며 같은 날의 실제 지급 확인이 필요하다.
- 월 신규 발행 300 FC, 자녀 1인 지급 100 FC, 가족 지급 300 FC의 한도는 서로 별도.
- 지급 한도 사용량 = 기록된 당월 지급 FC + 당월 ACTIVE/UNCERTAIN 처리권 예약 FC. 신청·승인만 된 요청은 FC는 잠기지만 지급 한도를 예약하지 않으므로 신청 시 검사는 예비, 처리권 획득 시 최종 검사.
- 마감 이후에도 이전 월의 잔액·준비금·미해결 처리권을 유지한다. 미해결 처리권이 존재하면 자동 새 처리권을 생성하거나 예약을 반환하지 않는다.
- 관리자가 월/일 경계를 넘긴 신청은 지급 전에 해당 날짜로 재검증한다. 기존 Claim으로 다른 날 신규 지급하지 않는다. 미지급 확인 후 Claim 종료 및 재획득. 뒤늦게 지급 사실이 확인되면 실제 지급일을 정직하게 기록하고 규칙 위반 여부를 감사한다. 한도 위반을 숨기기 위해 사실 기록을 막거나 날짜를 바꾸지 않는다. 예외 발생 시 발행·지급을 정지한다.
- 가족 운영자가 승인된 교육 예산을 확보하지 못했다면 새 발행을 정지한다. 기존 지원·FC를 아이에게 불리하게 변경하지 않는다.

## 6. 상태 머신

### 6.1 거래

```mermaid
stateDiagram-v2
    [*] --> PROPOSED
    PROPOSED --> AGREED: 양측 동의
    AGREED --> REVIEWED: 부모 검토
    REVIEWED --> LOCKED: 지급자 최종 수락·잠금
    LOCKED --> COMPLETED: 양측 이행 확인·이전
    LOCKED --> DISPUTED: 이의 제기·잠금 유지
    DISPUTED --> LOCKED: 확인 후 재개
    DISPUTED --> CANCELLED: 합의된 해결·잠금 해제
    PROPOSED --> CANCELLED: 거절·취소
    AGREED --> CANCELLED
    REVIEWED --> CANCELLED
    LOCKED --> CANCELLED: 잠금 해제 포함
    COMPLETED --> [*]
    CANCELLED --> [*]
```

자녀 거래는 부모 검토가 필요하다. 검토자가 당사자인 경우 다른 부모가 검토하고 확보할 수 없으면 보류한다. 부모 간 거래는 명시적 상호 합의 후 검토 요건을 충족한 상태로 전이한다. 거래 변경(금액·사유·당사자)은 기존 합의 무효화 후 새 제안으로 처리한다. 잠금 후 단순 이행 의문이 있다면 DISPUTED로 보류하고 해결 전 이전/해제를 선택하지 않는다. 현물 거래의 사실을 앱이 검증할 수는 없으므로 양측 확인과 부모 중재에 의존한다.

### 6.2 현금화

```mermaid
stateDiagram-v2
    [*] --> REQUESTED: FC 잠금
    REQUESTED --> APPROVED: 부모 승인
    REQUESTED --> REJECTED: 잠금 해제
    REQUESTED --> CANCELLED
    APPROVED --> CANCELLED: 미지급·Claim 없음
    APPROVED --> CLAIMED: 지급권·한도·재원 예약
    CLAIMED --> PAID_PENDING_ACK: 실제 지급 기록
    CLAIMED --> UNCERTAIN: 지급 여부 불확실
    CLAIMED --> APPROVED: 미지급 독립 확인·예약 반환
    UNCERTAIN --> PAID_PENDING_ACK: 지급 확인
    UNCERTAIN --> APPROVED: 미지급 독립 확인
    PAID_PENDING_ACK --> DISPUTED: 수령 이의
    PAID_PENDING_ACK --> COMPLETED: 수령 확인·소각
    DISPUTED --> COMPLETED: 확인된 수령·소각
    COMPLETED --> [*]
    CANCELLED --> [*]
    REJECTED --> [*]
```

지급 처리권을 얻은 담당자만 물리 지급을 진행한다. 기록이 불확실하면 다른 부모를 통한 대조 전까지 재지급하지 않는다. 자동 만료·잠금 반환은 금지한다. 수령 이의가 해결되지 않으면 PAID_PENDING_ACK/DISPUTED와 잠금 유지; FC 몰수나 지급 재시도 없음. 실제 지급액이 신청 금액과 다른 경우 별도 payout_incident에 사실을 기록하고 FROZEN으로 전환한다. 정상 PAY·BURN을 가장하지 않으며 불일치 해결 전 신규 지급을 진행하지 않는다. 단계별 실제 권한과 조건은 DATA_CONTRACT를 따른다.

## 7. 핵심 트랜잭션과 동시성

### 7.1 단일 DB 트랜잭션

모든 FC/KRW 명령은 다음 순서로 처리한다.

1. 토큰 검증 → 서버에서 member_id, family_id 및 활성 동의·권한 확인.
2. PostgreSQL 트랜잭션 시작, 가족 상태 레코드 잠금(SELECT ... FOR UPDATE). 동일 가족의 모든 경제·권한·동의·정책 변경은 이 락을 공통 획득한다.
3. actor 및 idempotency key의 기존 성공/최종 응답 조회. 동일 요청이면 저장된 결과; payload 불일치이면 거절. 일시 오류로 롤백된 명령은 재시도 가능.
4. 잠금 내 현재 상태, 소유자, 당사자 동의·부모 승인, 잔액, 월별 한도, 준비금, 요청 상태, 정책 버전 재검증.
5. 영향을 받는 account, hold, budget row 등을 정해진 ID 오름차순으로 잠금.
6. 저널·posting·hold·projection·지급 예약·상태·감사 기록을 한 트랜잭션 내 수행.
7. 명령의 성공 응답과 요청 해시 저장; 커밋 후 응답. 실패 시 전체 롤백.

단일 가족 직렬화로 잔액 잃어버린 갱신, 한도 경쟁, 이중 잠금 방지. 보호된 DB 명령 이외의 직접 UPDATE 금지. 거래량이 많은 서비스로 확장할 때만 세분 락을 별도 ADR로 검토한다.

### 7.2 멱등성·동시성 예시

- 30 FC 잔액에서 20 FC 두 건 동시 잠금: 먼저 커밋한 요청은 20 FC 잠금, 다음 요청은 10 FC 가용 확인 후 거절.
- 같은 idempotency key + 같은 요청 body: 동일 결과 반환, 재기입 없음.
- 다른 key로 동일 상태 전이 재요청: 상태 머신, hold 및 요청당 유일 제약으로 거절 또는 기존 결과 안내.
- 수령 확인 버튼을 여러 번 눌러도 요청당 BURN 1건.
- 지급 처리권을 두 부모가 동시에 요청해도 요청당 활성/불확실 처리권 1개.
- 읽기 응답은 커밋된 스냅샷. 네트워크 응답을 받지 못했다면 명령 상태를 조회하며, 현금 물리 지급 자체를 재시도하지 않는다.

### 7.3 UI와 물리 지급의 불확실한 경계

DB가 안전하게 처리권을 할당해도 물리적 현금을 정확히 한 번 건넸는지 자동으로 알 수 없다. 지급 전 반드시 처리권과 수량·일자를 표시하고 담당자만 진행한다. 현금 전달 후 앱 기록이 실패하거나 상태가 불확실하면 UNCERTAIN 상태로 중단 후 실제 전달 여부를 독립 확인한다. 즉, 소프트웨어 내 중복 기입은 방지하지만 실제 현금 전달 exactly-once는 보장하지 않으며 운영 절차가 필요하다.

## 8. 보안과 권한 설계

- 사용자 ID를 요청 본문에서 받더라도 인증된 actor와 일치 검증한다. 내 지갑 이체·현금화만 가능.
- 가족 초대는 단일 사용, 만료, 회수 가능; 초대 비밀 저장 시 해시. 개별 구성원의 계정을 사용한다.
- 부모 관리자 권한 변경은 지정 관리자 검토, 감사 기록 및 기존 가족 동의 범위와 연계. 관리자는 모든 개인 회고 열람권이 없다.
- 웹 API에는 인증 확인, 요청 검증, 동일 출처/CSRF 방지(세션 방식에 맞게), rate limit, 권한 확인 적용. 세션 비밀과 DB 관리자 비밀은 브라우저 코드·로그에 포함되지 않는다.
- APP DB 명령 역할은 필요한 좁은 저장 함수/트랜잭션만 호출하도록 구성한다. 읽기 전용 API·RLS로 데이터를 독립 보호한다. 앱에서 DB 서비스 권한을 사용하는 경우 RLS 우회 위험을 전제로 서버 측 family/actor 검증을 강제하며 관리자 쓰기 자격을 브라우저에 제공하지 않는다.
- 모든 가족 소유 테이블에 family_id. 복합 외래키로 교차 가족 연결 차단. RLS는 family membership·동의·소유자/공유 권한을 기본 deny에서 허용.
- 이름보다 별칭 권장. 학교, 주소, 계좌번호, 생년월일, 지급 증빙 사진 등은 필수 정보 아님. 회고 내용과 세션 비밀은 오류 로그에 출력하지 않는다.
- API에 자동 포인트 이체, 기본 지원 차감, 신앙 보상, 타인 랭킹 경로 없음.
- 참여 철회 시 신규 Action 기록·발행·거래·일반 공유를 차단. 본인 기존 잔액·거래 확인, 조정 요청, 완료된 물리 지급 수령 확인 및 기존 잔액의 안전한 정리는 제한된 권한으로 유지한다.

## 9. 정합성 검사·백업·운영

### 9.1 Reconciliation

모든 거래 커밋 시 영향을 받는 계정과 상태의 핵심 불변식을 확인한다. 전체 계산은 최소 일 1회 및 관리자 수동 요청으로 수행한다. 별도 작업자는 가족 락 하에서 일관된 스냅샷을 얻는다.

| 검증 | 계산 |
|---|---|
| 원장 보존 | 각 journal posting 합 = 0, 유통 FC 식 |
| projection | 각 계정의 posting 누계와 저장 잔액 일치 |
| 잠금 | HELD와 ACTIVE hold 수량, 근거 요청 상태 일치 |
| 준비금 | INV-KRW-03~07 |
| 월 한도 | MINT·PAY·Claim 기준 날짜별 재집계 |
| 중복 | 동일 요청당 지급·소각·최초 지급 1회 |
| 접근 경계 | 교차 가족 외래키·권한 변경 감사 |

불일치 발생 시 family economy_mode=FROZEN: 신규 발행, 전송, 신규 현금화, 신규 지급 처리권 금지. 진행 중 물리 지급은 사실 기록과 제한된 정정/수령 확인만 허용. 부모·가족에게 상황을 알리고, 자동 보정하지 않는다. 원인 분석·독립 검토·정정 후 불변식 통과를 남기고 운영 재개한다. VP·기본 생활지원과 분리한다.

### 9.2 감사·백업

- 명령마다 actor, family, operation, request ID, 정책, 상태 이전/이후, 시각, 결과를 남긴다. 민감한 자유서술이나 비밀은 감사 로그에 복사하지 않는다.
- 권한 변경, 지급·소각·정정, 운영 정지는 별도 운영 이벤트. 부모 관리자도 원장 원본 삭제 불가.
- 매일 암호화 백업/정기 내보내기 후보. 복구 목표 제안 RPO 24시간/RTO 4시간. 배포 플랜에 따라 확인 필요.
- 복원 시 신규 경제 명령 정지→원장 및 실제 지급 내역 대조→일치 검증→재개. 백업 시점 이후 실제 지급 기록이 누락될 수 있으므로 결코 자동 재지급하지 않는다.

## 10. 개발 저장소와 구현 순서

형식 예시:

```text
family-value/
  apps/web/
  src/modules/{family,actions,vp,fc,treasury,trade,cashout,support,review,audit}/
  src/server/{auth,commands,queries}/
  db/migrations/
  db/tests/
  tests/{unit,integration,e2e}/
  docs/{INTENT,FAMILY_CONSTITUTION,PRD,SDD,DATA_CONTRACT,TDD}.md
```

| 단계 | 작업 | 검증 게이트 |
|---|---|---|
| S1 | 가족·동의·RLS·시드 (합성 데이터) | 가족 격리와 미동의 차단 |
| S2 | FC/KRW 계정·저널·posting·정합성 검사 | 0합, 비음수, 준비금 등식 |
| S3 | 발행·계좌 잠금·가족 거래 | 동시성·재시도·한도 |
| S4 | 현금화 상태 머신·수동 지급 | 불확실 지급·수령 확인·소각 |
| S5 | VP·생활지원·회고·UI | 장부 독립성과 프라이버시 |
| S6 | 운영 보안·백업·E2E | 승인된 TDD 완료 후에만 실제 데이터 |

## 11. 검증과 미결정 사항

- 구체 인증·관리형 서비스 선택 및 배포 설정, 자녀의 개별 인증 UX, 데이터 삭제/내보내기 정책은 구현 전 검토.
- 최초 30 FC의 실제 배정과 참여 동의는 아직 미확정.
- KRW 월 FUND 등록 상한, 당사자 아닌 부모의 검토, 지급 처리권 당일화, 한도 위반 시 동결 등은 원장 안전을 위해 제안되었고 2026-12-25 SDD 승인으로 기술 기준선에 포함되었다. 실제 가족 운영 동의 및 구현 검증은 별도다.
- 본 문서의 설계는 구현 또는 테스트 실행 결과가 아니다. TDD에서 경쟁 조건, 월말, 물리 지급 불확실성, 권한 우회 및 백업 복구를 검증해야 한다.
- 승인된 Phase 0 및 PRD v1.0과 충돌 시 임의 구현하지 않고 변경 요청을 작성한다.
