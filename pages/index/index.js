/**
 * ============================================================================
 * 首页页面逻辑 (pages/index/index.js)
 * ============================================================================
 *
 * 【性能优化要点】
 * - 离屏Canvas: wx.createOffscreenCanvas 跳过 DOM 合成管线
 * - 图片缩放: maxSide=400 降低 getImageData 回读量
 * - 整数运算: (R*77+G*150+B*29)>>8 替代浮点
 * - 8路循环展开 + 热循环无分支
 * - 计时日志: 控制台输出各步骤耗时，方便定位瓶颈
 *
 * 注: wx.compressImage 会增加额外解码+重编码开销，实测更慢，已弃用。
 * ============================================================================
 */

const { computeHistogram } = require('../../utils/histogram-optimized');

Page({
  data: {
    imgSrc: "",
    showHistogram: false,
    costTime: 0,
    totalPixelCount: 0,
    statSum: 0,
    minGray: 255,
    maxGray: 0,
    peakGray: 0,
    maxCount: 0,
    isAccurate: false
  },

  /** Canvas 不缓存 —— 页面后台切换后节点/上下文会失效 */

  uploadImage() {
    const self = this;

    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],

      success: async (res) => {
        const tempFilePath = res.tempFiles[0].tempFilePath;
        self.setData({ imgSrc: tempFilePath, showHistogram: false });

        const start = Date.now();

        try {
          const checkData = await self.calcGrayHistogram(tempFilePath);
          const cost = Date.now() - start;

          self.setData({
            costTime: cost,
            totalPixelCount: checkData.totalPixel,
            statSum: checkData.statSum,
            minGray: checkData.minGray,
            maxGray: checkData.maxGray,
            peakGray: checkData.peakGray,
            maxCount: checkData.maxCount,
            isAccurate: checkData.totalPixel === checkData.statSum,
            showHistogram: true
          });

          await self.drawHistogram(checkData.histStat, checkData.maxCount);

          if (cost > 300) {
            wx.showToast({
              title: "耗时" + cost + "ms，超过300ms阈值",
              icon: "none",
              duration: 2000
            });
          } else {
            wx.showToast({
              title: "耗时" + cost + "ms，符合要求",
              icon: "success"
            });
          }
        } catch (err) {
          console.error("图片处理完整错误：", err);
          wx.showToast({ title: "处理图片失败", icon: "error" });
        }
      },

      fail: (err) => {
        wx.showToast({ title: "选择图片失败", icon: "error" });
        console.error("选图失败：", err);
      }
    });
  },

  /**
   * 计算灰度直方图
   *
   * 流程: getImageInfo → canvas 加载/解码 → drawImage(缩放到400px) → getImageData → computeHistogram
   * JPL 解码整个原图是硬开销，无法绕过。Canvas API 没有"解码时直接缩放"的能力。
   * 各步骤耗时会通过 console.log 输出，方便定位瓶颈。
   */
  async calcGrayHistogram(imgPath) {
    // ========================================
    // 每次创建新的离屏Canvas（避免缓存失效问题）
    // ========================================
    const t0 = Date.now();
    const canvas = wx.createOffscreenCanvas({ type: '2d' });
    const ctx = canvas.getContext('2d');

    // ========================================
    // 获取图片信息 + 计算目标尺寸
    // ========================================
    const imgInfo = await new Promise((resolve, reject) => {
      wx.getImageInfo({ src: imgPath, success: resolve, fail: reject });
    });

    const maxSide = 400;
    let w = imgInfo.width, h = imgInfo.height;

    if (w > maxSide || h > maxSide) {
      const scale = maxSide / Math.max(w, h);
      w = (w * scale) | 0;
      h = (h * scale) | 0;
    }

    const totalPixel = w * h;
    console.log(`[计时] getImageInfo: ${Date.now() - t0}ms, 目标尺寸: ${w}×${h}=${totalPixel}px`);

    // ========================================
    // 加载图片到离屏Canvas（此步骤含 JPEG 解码，是主要耗时点）
    // ========================================
    const t1 = Date.now();
    const img = canvas.createImage();
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error('图片加载失败'));
      img.src = imgPath;
    });
    console.log(`[计时] 图片加载+解码: ${Date.now() - t1}ms`);

    canvas.width = w;
    canvas.height = h;

    const t2 = Date.now();
    ctx.drawImage(img, 0, 0, w, h);
    console.log(`[计时] drawImage: ${Date.now() - t2}ms`);

    // ========================================
    // 提取像素 + 计算直方图
    // ========================================
    const t3 = Date.now();
    const imgData = ctx.getImageData(0, 0, w, h);
    console.log(`[计时] getImageData: ${Date.now() - t3}ms`);

    const t4 = Date.now();
    const result = computeHistogram(imgData.data, totalPixel);
    console.log(`[计时] computeHistogram: ${Date.now() - t4}ms`);
    console.log(`[计时] 总耗时: ${Date.now() - t0}ms`);

    return result;
  },

  /**
   * 绘制灰度直方图图表
   */
  async drawHistogram(histStat, maxCount) {
    // 每次重新查询节点（缓存会在页面后台切换后失效）
    const node = await new Promise((resolve) => {
      this.createSelectorQuery()
        .select('#displayCanvas')
        .fields({ node: true })
        .exec(res => resolve(res[0]?.node));
    });
    if (!node) return;

    const canvas = node;
    const ctx = canvas.getContext('2d');

    canvas.width = 256;
    canvas.height = 100;

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 256, 100);

    ctx.fillStyle = "#000000";
    ctx.beginPath();

    const invMax = maxCount === 0 ? 0 : 100 / maxCount;

    for (let grayVal = 0; grayVal < 256; grayVal++) {
      const count = histStat[grayVal];
      if (count > 0) {
        const barHeight = (count * invMax) | 0;
        ctx.rect(grayVal, 100 - barHeight, 1, barHeight);
      }
    }

    ctx.fill();
  }
});
