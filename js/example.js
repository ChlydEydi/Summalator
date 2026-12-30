import { cleanImage, cleanSummary } from './text.js';

export const example = {
  name: '图书馆通知.docx',
  example: true,
  summary: cleanSummary({
    language: 'Chinese',
    title: { original: '图书馆暑期开放安排', english: 'Library summer opening arrangements' },
    overview: {
      original: '图书馆七月至八月缩短开放时间，三楼阅览室因空调维修暂停使用，借书期限自动延长。',
      english: 'The library has shorter hours in July and August, the third-floor reading room is closed for air-conditioning repairs, and loans are extended automatically.',
    },
    points: [
      { original: '7月1日至8月31日，周一至周五9:00至17:00开放，周末闭馆。', english: 'From July 1 to August 31 it opens Monday to Friday, 9:00 to 17:00, and closes on weekends.' },
      { original: '三楼阅览室关闭至7月20日，读者可使用二楼自习区。', english: 'The third-floor reading room is closed until July 20. Readers can use the second-floor study area.' },
      { original: '6月20日后借出的图书统一延至9月5日归还，无需办理续借。', english: 'Books borrowed after June 20 are now due on September 5. There is no need to renew them.' },
    ],
    facts: [
      { label: 'Summer hours', value: 'Mon to Fri, 9:00 to 17:00' },
      { label: 'Room reopens', value: 'After July 20' },
      { label: 'Books due', value: 'September 5' },
    ],
    terms: [
      { original: '阅览室', reading: 'yuèlǎnshì', english: 'reading room' },
      { original: '续借', reading: 'xùjiè', english: 'to renew a loan', note: 'keep a borrowed book for longer' },
      { original: '闭馆', reading: 'bìguǎn', english: 'closed', note: 'used for libraries and museums' },
    ],
  }),
  images: [{
    name: 'Image 1',
    url: 'img/example-sign.png',
    reading: cleanImage({
      overview: {
        original: '图书馆门口的告示牌，写明开放时间和入馆须知。',
        english: 'A sign at the library entrance with the opening hours and two rules for visitors.',
      },
      items: [
        { original: '图书馆', reading: 'túshūguǎn', english: 'Library', box: [165, 375, 312, 625] },
        { original: '开放时间', reading: 'kāifàng shíjiān', english: 'Opening hours', box: [348, 431, 409, 569] },
        { original: '周一至周五 9:00—17:00', reading: 'zhōuyī zhì zhōuwǔ', english: 'Monday to Friday, 9:00 to 17:00', box: [420, 289, 490, 711] },
        { original: '请保持安静', reading: 'qǐng bǎochí ānjìng', english: 'Please keep quiet', note: 'A polite rule. 请 means please.', box: [685, 252, 749, 433] },
        { original: '馆内禁止饮食', reading: 'guǎnnèi jìnzhǐ yǐnshí', english: 'No food or drink inside', note: '禁止 means forbidden, so this one is a strict rule.', box: [685, 530, 749, 748] },
      ],
    }),
  }],
};
