// Shared by the 3D renderer and data generator so names and appearances agree.
export const CAT_LOOKS=Object.freeze({
  A:{breed:'狸花猫',description:'长长的狸花，喜欢安安静静地做梦。',coat:'tabby',fur:'short',face:'normal',palette:{base:'#9c8568',light:'#dbc7a4',dark:'#382f28',eye:'#a2b94a',nose:'#b87e71'}},
  B:{breed:'奶牛猫',description:'黑白小喇叭，睡梦里也会嘀嘀咕咕。',coat:'cow',fur:'short',face:'normal',palette:{base:'#f1ebdf',light:'#fff7e8',dark:'#302d2c',eye:'#c4bf51',nose:'#db9d99'}},
  C:{breed:'英短蓝猫',description:'圆脸蓝猫，总想把暖暖的阳光抱满怀。',coat:'blue',fur:'short',face:'round',palette:{base:'#7e8698',light:'#9ba1ad',dark:'#535c70',eye:'#dca54c',nose:'#9d7f88'}},
  D:{breed:'三花猫',description:'三色小糯米，靠着芝麻才睡得安心。',coat:'calico',fur:'short',face:'normal',palette:{base:'#f2e9d9',light:'#fff4df',dark:'#38332e',orange:'#cb8748',eye:'#b4b451',nose:'#da9b98'}},
  E:{breed:'布偶猫',description:'蓝眼睛的长毛布偶，是糯米最好的伙伴。',coat:'bicolor',fur:'long',face:'normal',palette:{base:'#e4d3b8',light:'#f7efdf',dark:'#776051',eye:'#5caccb',nose:'#d69e9c'}},
  F:{breed:'橘猫',description:'短短胖胖的小橘子，哪里都能睡得香。',coat:'ginger',fur:'short',face:'normal',palette:{base:'#d9a05e',light:'#f5d8a7',dark:'#ae703b',eye:'#c29a44',nose:'#d49687'}},
  G:{breed:'暹罗猫',description:'蓝眼睛的小奶盖，深色面罩和尾巴拐出一个弯。',coat:'point',fur:'short',face:'slender',palette:{base:'#d8c7a6',light:'#c9b493',dark:'#544237',eye:'#6eb7da',nose:'#7d5b5f'}},
  H:{breed:'波斯猫',description:'白色长毛的豆包，蓬蓬脸颊里藏着一个好梦。',coat:'solid-white',fur:'long',face:'flat-round',palette:{base:'#e7ddce',light:'#fff4df',dark:'#c2b29e',eye:'#cda15c',nose:'#d1a39e'}}
});

// Head dimensions, expression and coat silhouette for the eight characters.
export const CAT_FEATURES=Object.freeze({
  A:{head:[.423,.42,.405],ears:[.88,.94],cheek:.75,eyes:[.104,.074],rest:[.83,.69],slope:.08,lip:'quiet',greeting:{width:.74,height:.69,tilt:.13,eyes:1.04}},
  B:{head:[.427,.43,.41],ears:[.90,1.01],cheek:.95,eyes:[.112,.104],rest:[1,1],slope:.025,lip:'grin',greeting:{width:1.22,height:1.08,tilt:-.09,eyes:1.15}},
  C:{head:[.474,.43,.424],ears:[.72,.76],cheek:1.24,eyes:[.100,.101],rest:[.88,.91],slope:0,lip:'shy',greeting:{width:.80,height:.64,tilt:.07,eyes:1.13}},
  D:{head:[.416,.42,.401],ears:[.99,.89],cheek:.86,eyes:[.102,.083],rest:[.95,.12],slope:.08,lip:'wink',greeting:{width:.95,height:1,tilt:.19,eyes:1.08}},
  E:{head:[.457,.44,.416],ears:[.88,.93],cheek:1.28,eyes:[.111,.089],rest:[.84,.84],slope:-.15,lip:'gentle',greeting:{width:.76,height:.68,tilt:-.12,eyes:1.02}},
  F:{head:[.443,.42,.418],ears:[.78,.85],cheek:1.05,eyes:[.111,.085],rest:[.33,.34],slope:.10,lip:'beam',greeting:{width:1.10,height:1.27,tilt:.10,eyes:1.16}},
  G:{head:[.382,.447,.40],ears:[1.09,.98],cheek:.69,eyes:[.095,.091],rest:[.78,1.02],slope:-.05,lip:'curious',greeting:{width:.65,height:.91,tilt:-.17,eyes:1.23}},
  H:{head:[.468,.415,.421],ears:[.61,.63],cheek:1.38,eyes:[.101,.078],rest:[.10,.14],slope:.045,lip:'sleepy',greeting:{width:.85,height:1.17,tilt:-.07,eyes:1.02}},
});
