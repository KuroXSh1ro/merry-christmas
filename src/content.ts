/** Toàn bộ lời văn của trải nghiệm. Sửa nội dung thư và lời chúc ở đây. */

export interface LetterBlock {
  kind: 'date' | 'salute' | 'body' | 'sign' | 'ps';
  text: string;
}

export const LETTER: LetterBlock[] = [
  { kind: 'date', text: 'Đêm 24 tháng 12' },
  { kind: 'salute', text: 'Gửi bạn,' },
  {
    kind: 'body',
    text: 'Mình không biết năm vừa rồi của bạn thế nào. Chắc có những ngày rất vui, và cả những ngày bạn chỉ mong mau qua. Dù thế nào, bạn cũng đã đi đến tận đây rồi. Mình mừng vì điều đó.',
  },
  {
    kind: 'body',
    text: 'Đêm nay, mong bạn được ngồi cạnh người mình thương, có thứ gì ấm trong tay và chẳng phải vội đi đâu. Còn nếu bạn đang ở một mình, hãy để lá thư này ngồi cùng bạn một lát.',
  },
  {
    kind: 'body',
    text: 'Nhớ giữ lại một chút ánh sáng, for the days that need\u00a0it.',
  },
  { kind: 'sign', text: 'Merry Christmas, with all my heart' },
  { kind: 'ps', text: 'T.B. Đọc xong, bạn gấp thư lại nhé. Nó biết phải đi đâu.' },
];

export const ENVELOPE = {
  to: 'Gửi bạn',
  line1: 'nơi ô cửa vẫn còn sáng đèn',
  line2: 'Đêm 24 tháng 12',
  stamp: 'Bưu chính Mùa đông',
};

export const LINES = {
  surprise: 'A little Christmas surprise for you',
  open: 'Mở thư',
  finishWriting: 'Hiện hết thư',
  fold: 'Gấp lá thư',
  flight: ['Mỗi lá thư đọc xong', 'đều hoá thành một ngôi sao'],
  title: 'Giáng sinh an lành',
  hint: 'Chạm vào những hộp quà, chiếc chuông và ngôi sao.',
  finaleTitle: 'Cả khu rừng đã lên đèn',
  finale: 'Cảm ơn bạn đã mở lá thư này. Merry Christmas.',
  again: 'Đọc lại từ đầu',
};

export type GiftId = 'calm' | 'home' | 'hope' | 'joy' | 'love';

export const GIFTS: { id: GiftId; name: string; wish: string }[] = [
  { id: 'home', name: 'Ấm áp', wish: 'Mong lúc nào cũng có một ô cửa sáng đèn đợi bạn về.' },
  { id: 'calm', name: 'Bình yên', wish: 'Mong bạn có những đêm ngủ thật sâu, và những buổi sáng không cần báo thức.' },
  { id: 'joy', name: 'Niềm vui', wish: 'Mong bạn vẫn thấy vui vì những thứ nhỏ xíu, như một đoàn tàu đồ chơi chạy quanh gốc cây.' },
  { id: 'love', name: 'Yêu thương', wish: 'Người thương bạn nhiều hơn bạn nghĩ. Mỗi ngôi sao giấy trên cây là một người.' },
  { id: 'hope', name: 'Hy vọng', wish: 'Ước đi. Điều đầu tiên bạn vừa nghĩ đến ấy, mong nó thành thật.' },
];

export const BELL_WISHES = [
  'Bình an nhé',
  'Nhớ mặc ấm',
  'Tối nay ngủ ngon nhé',
  'Gọi về nhà một cuộc đi',
  'Warm hands, warm heart',
  'Năm mới sẽ dịu dàng hơn',
];
