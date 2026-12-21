// This question bank stays on the server. Only selected fragments are public.
export const words = [
  {
    answer: "크리스마스 트리",
    clues: [
      "예수의 탄생을 기념하는",
      "성탄절이 다가오면",
      "거실 한쪽에 세워요.",
      "초록빛 가지에는",
      "반짝이는 전구를 감고",
      "알록달록한 공과",
      "작은 종을 매달아요.",
      "꼭대기에는 별을 얹고",
      "아래에는 선물을 놓는",
      "나무 장식이에요.",
    ],
  },
  {
    answer: "눈사람",
    clues: [
      "하얀 눈이 내린 날",
      "마당에 나가서",
      "동그란 덩이를 굴려",
      "큰 몸통 위에",
      "작은 머리를 얹어요.",
      "나뭇가지로 팔을 달고",
      "당근으로 코를 만들고",
      "목도리를 둘러 줘도",
      "햇살이 따뜻해지면",
      "녹아 버리는 친구예요.",
    ],
  },
  {
    answer: "루돌프",
    clues: [
      "깜깜한 겨울밤",
      "안개가 짙게 끼면",
      "반짝이는 빨간 코로",
      "어두운 길을 밝히며",
      "친구들보다 앞장서서",
      "선물로 가득한",
      "산타의 썰매를 끌고",
      "밤하늘을 달리는",
      "뿔 달린 순록의",
      "이름은 무엇일까요?",
    ],
  },
];

export function wordView(s, actor) {
  const { answer, clues } = words[s.n];
  return {
    clues: clues.map((text, i) => (s.revealed.includes(i) ? text : null)),
    ...(actor === "mc" || s.phase === "RESULT" ? { answer } : {}),
  };
}
