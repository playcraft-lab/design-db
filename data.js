// 尺寸資料庫（公分）。孩童、女、男的主要尺寸取自 OTTOBRE design 公開尺寸表；其餘欄位由 fill() 推估。
const SIZES={
 kid:{label:'孩童',key:'height',cols:['height','bust','waist','hip','backWaist','arm','outleg','shoulder'],rows:[
 [92,54,53,58,22.5,32,54,8],[98,56,54,60,24,34,58,8.4],[104,58,55,62,25,36,62,8.8],[110,60,56,64,26.5,38,66,9.2],[116,62,57,66,28,40,70,9.6],[122,64,58,68,29.5,42,74,10],
 [128,66,59,70,31,44,78,10.4],[134,68,61,72,32.5,46,82,10.8],[140,71,63,75,34,49,86,11.2],[146,75,66,78,35.5,51.5,90,11.6],[152,78,68,81,37,54,93.5,12],[158,81,70,84,39,56.5,97,12.5],[164,84,72,87,41,59,100.5,13],[170,87,74,90,43,61.5,104,13.5]]},
 woman:{label:'成人女',key:'size',chartH:168,defH:160,cols:['size','bust','hip','waist','outleg','shoulder','arm','backWaist','upperArm'],rows:[
 [34,80,90,64,106,13,59.3,40.4,24.9],[36,84,93,67,106,13.1,59.7,40.6,26.2],[38,88,96,70,106,13.2,60,40.9,27.5],[40,92,99,74,107,13.3,60.2,41.1,28.8],[42,96,102,78,107,13.5,60.4,41.3,30.1],[44,100,106,82,107,13.7,60.6,41.5,31.4],[46,104,110,86,107,13.9,60.8,41.7,32.8],[48,110,115,91,107,14.2,61,41.9,34.2],[50,116,120,97,108,14.4,61.2,42.1,35.6],[52,122,125,103,108,14.6,61.4,42.3,37]]},
 man:{label:'成人男',key:'size',chartH:180,defH:173,cols:['size','bust','hip','waist','outleg','shoulder','arm','backWaist','neck'],rows:[
 [46,92,94,80,112,14,64,44.4,39],[48,96,98,84,112,14.3,64,44.7,40],[50,100,102,88,112,14.6,64,45,41],[52,104,106,92,112,14.9,64,45.3,42],[54,108,110,96,112,15.2,65,45.6,43],[56,112,114,100,112,15.5,65,45.9,44],[58,116,118,104,112,15.8,65,46.2,45],[60,120,122,108,112,16.1,65,46.5,46]]}
};
const MEAS=[['height','身高','赤腳站直'],['bust','胸圍','胸部最豐滿處水平一圈'],['waist','腰圍','腰最細處一圈'],['hip','臀圍','臀部最寬處一圈'],['backWaist','背長','後頸突出的骨頭到腰線'],['shoulder','單邊肩長','頸側到肩點'],['arm','手臂長','肩點經手肘到手腕'],['outleg','腿長（外側）','腰線到腳底'],['neck','頸圍','頸根一圈'],['head','頭圍','眉上、耳上一圈'],['upperArm','上臂圍','上臂最粗處'],['rise','股上','坐姿腰線到椅面'],['hand','手長','手腕到中指尖'],['foot','腳長','腳跟到最長腳趾']];
// 尺寸表沒有的欄位，用比例推估；使用者量了實際尺寸就會覆蓋
function fill(m,g){
 const e={}, put=(k,v)=>{if(m[k]==null){m[k]=Math.round(v*10)/10;e[k]=1}};
 put('neck',g==='kid'?m.bust*.25+12.7:g==='man'?m.bust*.25+16:m.bust*.2+17);
 put('head',g==='kid'?Math.min(56.5,43+m.height*.08):g==='man'?58:56);
 put('upperArm',g==='man'?m.bust*.33-1:m.bust*.32-1.5);
 put('rise',g==='kid'?m.height*.113+7.5:m.height*.1+m.hip*.11);
 put('hand',m.height*.107);put('foot',m.height*.152);
 return e;
}
function sizeFrom(g,key,height){
 const S=SIZES[g],R=S.rows,m={};let i=0;
 while(i<R.length-2&&key>R[i+1][0])i++;
 const t=(key-R[i][0])/(R[i+1][0]-R[i][0]);
 S.cols.forEach((c,j)=>{m[c]=Math.round((R[i][j]+(R[i+1][j]-R[i][j])*t)*10)/10});
 if(g!=='kid'){delete m.size;m.height=height||S.defH;const f=m.height/S.chartH;for(const k of['backWaist','arm','outleg'])m[k]=Math.round(m[k]*f*10)/10}
 const est=fill(m,g);return{m,est};
}
const SOURCES=[
 ['fc','FashionCapital 基本上身原型','https://www.fashioncapital.co.uk/tools/how-to-construct-a-basic-bodice-block/','領寬＝頸圍 ÷ 5 − 0.2，胸寬加放鬆份。這裡改成無褶的寬鬆版'],
 ['ft','FashionCapital 基本褲原型','https://www.fashioncapital.co.uk/tools/how-to-construct-a-basic-trouser-block/','臀圍四等分、前後襠寬不同、後襠點略降的做法'],
 ['ms','Minerva 袖子與袖窿的關係','https://minervapatterns.com/blog/the-sleeve-block-and-armhole-relationship-explained','襯衫袖山 10.4 cm 配袖窿 57 cm、不加縮縫；袖山越高袖越窄'],
 ['mh','Minerva 合頭的兜帽','https://minervapatterns.com/blog/drafting-a-hood-that-fits','帽高＝頭高的一半加鬆份，帽底長度要等於領圍的一半'],
 ['oc','OTTOBRE 兒童尺寸表 92–122','https://www.ottobredesign.com/en/?p=19037','孩童身高 92–122 的各部位尺寸'],
 ['ob','OTTOBRE 男童尺寸表 128–170','https://www.ottobredesign.com/wp/wp-content/uploads/fill-in_size-chart_boys_EN.pdf','身高 128–170 的各部位尺寸'],
 ['ow','OTTOBRE 女裝尺寸表','https://www.ottobredesign.com/wp/wp-content/uploads/OTTOBRE_fill-in_size_chart_women_EN.pdf','歐碼 34–52'],
 ['om','OTTOBRE 男裝尺寸表','https://www.ottobredesign.com/wp/wp-content/uploads/OTTOBRE_fill-in_size_chart_men_EN-1.pdf','歐碼 46–60'],
 ['ws','While She Naps 頭部襠片','https://whileshenaps.com/elements-of-soft-toy-design-8-head-gussets/','布偶頭用襠片或分片增加寬度，先用便宜布試做再修'],
 ['wf','WikiFur 布偶裝製作','https://en.wikifur.com/wiki/Fursuit_construction','頭套泡棉底、視窗網、透氣孔、墊體、拉鍊藏法'],
 ['tb','Treasurie 布球版型','https://blog.treasurie.com/fabric-ball-pattern/','球形用六片瓜瓣、縫份 1 cm、返口 5 cm'],
 ['hj','Sew Guide 羽織外套','https://sewguide.com/haori-jacket-pattern/','直線裁的身片、領條一路接到前緣。尺寸改由身形計算'],
 ['hd','DRCOS 羽織做法','https://dr-cos.info/fp-haori.html','簡化版羽織的縫製順序：沒有裡布和側邊布片'],
 ['mp','Minerva 百褶算法','https://minervapatterns.com/blog/drafting-pleats-knife-box-and-inverted','褶子互相貼齊時，布寬約是完成寬的 3 倍'],
 ['bc','Popverse 靴套做法','https://www.thepopverse.com/cosplay-boot-cover-cosplay-how-to-guide/','照鞋子側面描形、用彈性布，前後接縫後貼到鞋底'],
 ['hw','HalloweenCostumes 假髮整理','https://www.halloweencostumes.com/blog/p-856-wig-styling-tutorials.aspx','髮網、斜剪、少量多次修剪，合成假髮不能用一般電棒'],
 ['ef','Kamui Cosplay 泡棉製作','https://www.kamuicosplay.com/2017/10/09/foamcos/','泡棉厚度、強力膠兩面塗、通風與打底'],
 ['ac','Artsy Craft dotcom 貼文','https://www.youtube.com/@Artsycraftdotcom','14 款服裝的款式、分片與看得清楚的尺寸。依貼文截圖改寫成公式，不含原圖']
];
