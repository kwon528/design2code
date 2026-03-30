# bpmn/

이 디렉토리의 파일은 **Claude Code가 자동 생성**합니다.

직접 편집하지 마세요. 시나리오 md를 수정한 후 Claude Code로 재생성하세요.

## 생성 명령어

```bash
# scripts/generate-bpmn.sh 실행 또는 Claude Code에서 직접:
"scenarios/{기능명}.md 읽고 bpmn/{기능명}.bpmn BPMN 2.0 XML 생성해줘.
 Swim Lane은 사용자/Frontend/Backend/외부시스템으로 구분"
```

## 파일 규칙

- 파일명: `{기능명}.bpmn` (scenarios/ 의 md 파일명과 동일)
- 형식: BPMN 2.0 표준 XML
- Swim Lane: 사용자 / Frontend / Backend / 외부시스템
- 게이트웨이: XOR (조건 분기), AND (병렬 처리)
