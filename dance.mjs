import sharp from "sharp";
import { join } from "node:path";

// Each cell is a hand-off between poses in the same 1.28 s loop as the parents.
const sheet = "art/raccoon-poses.png";
const { width, height } = await sharp(sheet).metadata();
const poses = [];
for (let i = 0; i < 4; i++) {
  const cell = await sharp(sheet).extract({
    left: Math.floor(width / 2) * (i % 2),
    top: i < 2 ? 0 : Math.floor(height / 2),
    width: Math.floor(width / 2),
    height: Math.floor(height / 2),
  }).png().toBuffer();
  poses.push(await sharp(cell).trim({threshold:32})
    .resize({height:[335,350,304,350][i]}).png()
    .toBuffer({resolveWithObject:true}));
}
const vault = await sharp("client/public/intro/vault.png").resize(288).png().toBuffer();
const frames = [], combined = [];
for (let n = 0; n < 16; n++) {
  const t = n % 8;
  const i = t === 0 ? 2 : t === 1 || t === 7 ? 0 : n < 8 ? 1 : 3;
  const { data, info } = poses[i];
  const left = Math.round((384-info.width)/2) + [-23,-16,-21,0][i];
  const top = 375-info.height-[0,0,0,7,10,7,0,0][t];
  const dancer = { input:data, left, top };
  for (const withVault of [false,true]) {
    const frame = await sharp({create:{
      width:384,height:withVault ? 648 : 384,channels:4,background:"#00000000"
    }}).composite(withVault ? [{input:vault,left:48,top:361},dancer] : [dancer])
      .png().toBuffer();
    (withVault ? combined : frames).push(frame);
  }
}
const save = (images,path) => sharp(images,{join:{animated:true}})
  .gif({loop:0, delay:Array(16).fill(80),keepDuplicateFrames:true,dither:0})
  .toFile(path);
await save(frames,"client/public/finale/4.gif");
if(process.argv[2]) await save(combined,join(process.argv[2],"Santa-Raccoon.gif"));
