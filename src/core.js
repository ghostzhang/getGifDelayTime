/**
 * getGifDelayTime 核心：GIF 帧延迟解析 + 雪碧图 @keyframes CSS 生成。
 *
 * 纯 JS，无 DOM / Node 依赖；可用于浏览器、WebView、Node。
 */

/**
 * 解析 GIF 字节流，返回画面尺寸、每帧延迟（单位 1/100 秒）与累计百分比。
 *
 * 行为约定：
 * - DelayTime 为 0 时按 4（1/100 秒）处理
 * - 每帧百分比 = 累计延迟 / 总延迟 * 100，toFixed(2)
 *
 * @param {Uint8Array|ArrayLike<number>} input GIF 字节
 * @returns {{width:number,height:number,delays:number[],total:number,percents:string[]}}
 */
export function parseGif(input) {
  const bytes = input instanceof Uint8Array ? input : Uint8Array.from(input);
  if (bytes.length < 13) {
    throw new Error('不是有效的 GIF 文件');
  }

  const sig = String.fromCharCode(bytes[0], bytes[1], bytes[2]);
  const ver = String.fromCharCode(bytes[3], bytes[4], bytes[5]);
  if (sig !== 'GIF' || (ver !== '87a' && ver !== '89a')) {
    throw new Error('不是有效的 GIF 文件');
  }

  const width = bytes[6] | (bytes[7] << 8);
  const height = bytes[8] | (bytes[9] << 8);
  const packed = bytes[10];

  let pos = 13;
  if (packed & 0x80) {
    // 全局颜色表：3 * 2^(N+1) 字节
    pos += 3 * (1 << ((packed & 0x07) + 1));
  }

  const delays = [];

  while (pos < bytes.length) {
    const block = bytes[pos];

    if (block === 0x3b) {
      // Trailer
      break;
    }

    if (block === 0x21) {
      // Extension: 0x21 + label
      const label = bytes[pos + 1];
      pos += 2;

      if (label === 0xf9 && bytes[pos] >= 4) {
        // Graphic Control Extension: size, packed, delay(LE 2), transparent index
        const size = bytes[pos];
        let delay = bytes[pos + 2] | (bytes[pos + 3] << 8);
        if (delay === 0) {
          delay = 4;
        }
        delays.push(delay);
        pos += 1 + size;
        pos = skipSubBlocks(bytes, pos);
      } else {
        // 其它扩展（NETSCAPE2.0/XMP/注释等）：按 sub-block 通用跳过
        pos = skipSubBlocks(bytes, pos);
      }
      continue;
    }

    if (block === 0x2c) {
      // Image Descriptor: 0x2C + 9 字节
      const imagePacked = bytes[pos + 9];
      pos += 10;
      if (imagePacked & 0x80) {
        // 局部颜色表
        pos += 3 * (1 << ((imagePacked & 0x07) + 1));
      }
      pos += 1; // LZW Minimum Code Size
      pos = skipSubBlocks(bytes, pos);
      continue;
    }

    // 未知字节：跳过 1 字节后继续
    pos += 1;
  }

  const total = delays.reduce((sum, d) => sum + d, 0);
  let cumulative = 0;
  const percents = delays.map((d) => {
    cumulative += d;
    return ((cumulative / total) * 100).toFixed(2);
  });

  return { width, height, delays, total, percents };
}

/**
 * 跳过 GIF sub-block 链（每块 1 字节长度 + 数据，0 长度结束）。
 * @param {Uint8Array} bytes
 * @param {number} pos 指向第一个 sub-block 的长度字节
 * @returns {number} 结束符之后的位置
 */
function skipSubBlocks(bytes, pos) {
  while (pos < bytes.length) {
    const size = bytes[pos];
    pos += 1;
    if (size === 0) {
      break;
    }
    pos += size;
  }
  return pos;
}

/**
 * 生成横/竖雪碧图 @keyframes CSS 文本（含标题行）。
 *
 * @param {object} opts
 * @param {number} opts.width GIF 画面宽
 * @param {number} opts.height GIF 画面高
 * @param {string[]} opts.percents 每帧累计百分比字符串（如 "33.33"）
 * @param {string} [opts.unit='rpx'] 位移单位
 * @param {string} [opts.className='classname'] keyframes 名称
 * @returns {string}
 */
export function generateCSSBlocks({ width, height, percents, unit = 'rpx', className = 'classname' }) {
  const clean = (text) => text.replace(new RegExp('-+0' + unit, 'gi'), '0');

  let vertical = '@keyframes ' + className + '{ \n';
  for (let index = 0; index < percents.length; index++) {
    const e = percents[index];
    vertical += e + '% { background-position: 0 -' + height * index + unit + ';}\n';
  }
  vertical += '}';

  let horizontal = '@keyframes ' + className + '{ \n';
  for (let index = 0; index < percents.length; index++) {
    const e = percents[index];
    horizontal += e + '% { background-position: -' + width * index + unit + ' 0;}\n';
  }
  horizontal += '}';

  return { vertical: clean(vertical), horizontal: clean(horizontal) };
}

export function generateCSS(opts) {
  const { vertical, horizontal } = generateCSSBlocks(opts);
  return '\\* 竖向雪碧图 *\\\n' + vertical + '\n\n\n' +
    '\\* 横向雪碧图 *\\\n' + horizontal;
}

/**
 * 一步完成：GIF 字节 → 解析结果 + CSS。
 *
 * @param {Uint8Array|ArrayLike<number>} bytes
 * @param {{unit?:string, className?:string}} [options]
 */
export function analyzeGif(bytes, options = {}) {
  const gif = parseGif(bytes);
  const css = generateCSS({
    width: gif.width,
    height: gif.height,
    percents: gif.percents,
    unit: options.unit,
    className: options.className,
  });
  return {
    ...gif,
    durationSeconds: gif.total / 100,
    css,
  };
}

export default { parseGif, generateCSS, generateCSSBlocks, analyzeGif };
