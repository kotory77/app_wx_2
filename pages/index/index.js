/**
 * ============================================================================
 * 首页页面逻辑 (pages/index/index.js)
 * ============================================================================
 * 
 * 页面名称: 灰度直方图生成页面
 * 核心功能:
 * 1. 选择/拍照上传图片
 * 2. 计算图片的灰度值直方图
 * 3. 实时性能监测（处理耗时统计）
 * 4. Canvas 绘制直方图可视化图表
 * 
 * 技术要点:
 * - Canvas 2D API: 用于图像像素操作和绘制
 * - 灰度值转换: 使用标准加权公式 Gray = R*0.299 + G*0.587 + B*0.114
 * - 性能优化: 异步操作和超时控制
 * 
 * ============================================================================
 */

Page({
  /**
   * 页面初始数据
   * 所有在 onLoad 之前需要使用的数据都应该在这里初始化
   */
  data: {
    // ===== 图片信息 =====
    imgSrc: "",                    // 选中的图片临时文件路径
    
    // ===== 显示状态 =====
    showHistogram: false,          // 是否显示直方图卡片和画布 (布尔值)
    
    // ===== 性能统计 =====
    costTime: 0,                   // 灰度直方图计算耗时 (毫秒)
    
    // ===== 像素统计信息 =====
    totalPixelCount: 0,            // 图片总像素数 (宽度 × 高度)
    statSum: 0,                    // 统计的像素总数 (应该等于 totalPixelCount)
    
    // ===== 灰度值统计 =====
    minGray: 255,                  // 图片中最小的灰度值 (0-255)
    maxGray: 0,                    // 图片中最大的灰度值 (0-255)
    peakGray: 0,                   // 出现频率最高的灰度值 (众数)
    maxCount: 0,                   // 频率最高的灰度值出现的次数
    
    // ===== 数据完整性检查 =====
    isAccurate: false              // 是否准确: statSum === totalPixelCount
  },

  /**
   * 图片上传/选择处理函数
   * 
   * @description 触发微信相册选择或相机拍照界面，
   *              用户选择或拍摄图片后自动计算灰度直方图
   * 
   * 执行流程:
   * 1. 打开相册/相机选择界面
   * 2. 获取用户选择的图片路径
   * 3. 调用 calcGrayHistogram() 计算灰度直方图
   * 4. 更新页面数据和显示状态
   * 5. 调用 drawHistogram() 绘制可视化图表
   * 6. 性能反馈 (显示耗时和是否超过阈值)
   */
  uploadImage() {
    const self = this;  // 保存 Page 实例引用，用于在异步回调中访问
    
    // ===== 打开相册/相机选择界面 =====
    wx.chooseMedia({
      count: 1,                          // 只选择 1 张图片
      mediaType: ['image'],              // 只选择图片，不选视频
      sourceType: ['album', 'camera'],   // 支持从相册和相机选择
      
      /**
       * 用户选择图片成功后的回调
       * @param {Object} res - 返回结果对象
       * @param {Array} res.tempFiles - 选中的文件数组，包含文件路径和大小
       */
      success: async (res) => {
        // 获取选中图片的临时文件路径
        // 这个路径是微信提供的临时地址，仅在本次会话有效
        const tempFilePath = res.tempFiles[0].tempFilePath;
        
        // 更新页面状态: 显示所选图片，隐藏直方图
        self.setData({ imgSrc: tempFilePath, showHistogram: false });

        // ===== 灰度直方图计算 =====
        // 记录计算开始时间，用于计算耗时
        const start = Date.now();
        
        try {
          // 异步调用灰度直方图计算函数
          // 返回结果包含：直方图数据、灰度值统计等
          const checkData = await self.calcGrayHistogram(tempFilePath);
          
          // 计算实际耗时 (毫秒)
          const cost = Date.now() - start;

          // ===== 更新页面统计数据 =====
          // 这一步必须先完成，以便 canvas 元素在 DOM 中渲染
          self.setData({
            costTime: cost,                                    // 处理耗时
            totalPixelCount: checkData.totalPixel,             // 总像素数
            statSum: checkData.statSum,                        // 统计像素总和
            minGray: checkData.minGray,                        // 最小灰度值
            maxGray: checkData.maxGray,                        // 最大灰度值
            peakGray: checkData.peakGray,                      // 众数灰度值
            maxCount: checkData.maxCount,                      // 最高频数
            // 检查数据完整性: 统计的像素数是否等于图片总像素数
            isAccurate: checkData.totalPixel === checkData.statSum,
            showHistogram: true                                // 显示直方图卡片
          });

          // ===== 绘制直方图可视化 =====
          // 等待 canvas 元素在 DOM 中渲染完成后再绘制
          // 这是异步操作，因为 setData 之后需要等 DOM 更新
          await self.drawHistogram(checkData.histStat, checkData.maxCount);

          // ===== 性能反馈 =====
          // 根据耗时是否超过 300ms 的阈值显示不同的提示
          if (cost > 300) {
            // 超时警告: 显示黄色警告信息
            wx.showToast({ 
              title: "耗时" + cost + "ms，超过300ms阈值", 
              icon: "none",              // 不显示图标
              duration: 2000             // 显示 2 秒
            });
          } else {
            // 成功提示: 显示绿色成功信息
            wx.showToast({ 
              title: "耗时" + cost + "ms，符合要求", 
              icon: "success"            // 显示对勾图标
            });
          }
        } catch (err) {
          // ===== 错误处理 =====
          // 捕获处理过程中的任何异常
          console.error("图片处理完整错误：", err);
          
          // 向用户显示错误提示
          wx.showToast({ 
            title: "处理图片失败", 
            icon: "error" 
          });
        }
      },
      
      /**
       * 用户取消选择或选择失败的回调
       * @param {Object} err - 错误信息对象
       */
      fail: (err) => {
        wx.showToast({ 
          title: "选择图片失败", 
          icon: "error" 
        });
        console.error("选图失败：", err);
      }
    });
  },

  /**
   * 计算图片灰度值直方图
   * 
   * @description 这是整个应用的核心计算函数，负责：
   *              1. 获取 Canvas 节点
   *              2. 获取图片信息并适度缩放
   *              3. 将图片加载到 Canvas
   *              4. 提取像素数据
   *              5. 计算灰度值直方图和统计量
   * 
   * 灰度值计算原理:
   * - 标准转换公式: Gray = R * 0.299 + G * 0.587 + B * 0.114
   * - 这个公式基于人眼对不同色道的敏感度
   * - R(红):0.299, G(绿):0.587, B(蓝):0.114 (权重和为 1)
   * - 绿色的权重最高，因为人眼对绿色最敏感
   * 
   * @param {string} imgPath - 图片的临时文件路径
   * @returns {Promise<Object>} 直方图计算结果对象
   * @returns {Uint32Array} result.histStat - 长度为 256 的数组，
   *                        索引表示灰度值(0-255)，值表示该灰度值的像素计数
   * @returns {number} result.totalPixel - 图片的总像素数
   * @returns {number} result.statSum - 统计的像素总数 (通常等于 totalPixel)
   * @returns {number} result.minGray - 图片中出现的最小灰度值
   * @returns {number} result.maxGray - 图片中出现的最大灰度值
   * @returns {number} result.peakGray - 频率最高的灰度值 (众数)
   * @returns {number} result.maxCount - 最高频率 (出现次数最多的灰度值的个数)
   */
  async calcGrayHistogram(imgPath) {
    // ========================================
    // 步骤 1: 获取 Canvas 节点
    // ========================================
    // 使用 createSelectorQuery 获取隐藏的 Canvas 节点
    // 这个 Canvas 仅用于图像数据提取，不需要显示给用户
    const query = this.createSelectorQuery();
    
    // 异步获取 Canvas DOM 节点
    const imgCanvasNode = await new Promise((resolve) => {
      query.select('#imgCanvas')
        .fields({ node: true })  // 获取原生 Canvas 节点，而非 Canvas 组件
        .exec(res => resolve(res[0]?.node));
    });

    // 检查 Canvas 节点是否成功获取
    if (!imgCanvasNode) {
      throw new Error('Canvas节点未找到，请检查 canvas 是否正确渲染');
    }

    const imgCanvas = imgCanvasNode;
    // 获取 2D 绘图上下文，用于后续的绘图和像素操作
    const imgCtx = imgCanvas.getContext('2d');

    // ========================================
    // 步骤 2: 获取图片信息并智能缩放
    // ========================================
    // 调用微信 API 获取图片的原始宽度和高度
    const imgInfo = await new Promise((resolve, reject) => {
      wx.getImageInfo({ 
        src: imgPath, 
        success: resolve,  // 成功获取图片信息
        fail: reject       // 失败时抛出异常
      });
    });

    // 定义最大允许的图片边长 (像素)
    // 超过这个大小的图片会被等比例缩小，以降低计算复杂度
    const maxSide = 1200;
    
    // 初始化图片尺寸
    let w = imgInfo.width, h = imgInfo.height;
    
    // 判断是否需要缩放
    if (w > maxSide || h > maxSide) {
      // 计算缩放比例 (取较大边与 maxSide 的比值)
      const scale = maxSide / Math.max(w, h);
      
      // 等比例缩放宽度和高度
      w = Math.floor(w * scale);
      h = Math.floor(h * scale);
    }
    
    // 计算缩放后的总像素数
    const totalPixel = w * h;

    // ========================================
    // 步骤 3: 加载图片到 Canvas
    // ========================================
    // 在 Canvas 中创建一个图片对象
    const img = imgCanvas.createImage();
    
    // 使用 Promise.race 实现带超时的图片加载
    // 10 秒内必须加载完成，否则抛出超时异常
    await Promise.race([
      new Promise((resolve, reject) => {
        // 图片加载成功回调
        img.onload = resolve;
        
        // 图片加载失败回调
        img.onerror = () => reject(new Error('图片加载失败'));
        
        // 设置图片源，触发加载
        img.src = imgPath;
      }),
      // 超时控制: 10 秒后如果还没加载完成，则拒绝 Promise
      new Promise((_, reject) => setTimeout(() => reject(new Error('图片加载超时(10s)')), 10000))
    ]);

    // 设置 Canvas 的实际尺寸为缩放后的图片尺寸
    imgCanvas.width = w;
    imgCanvas.height = h;
    
    // 将图片绘制到 Canvas 上
    // 参数: (图片对象, x坐标, y坐标, 目标宽度, 目标高度)
    imgCtx.drawImage(img, 0, 0, w, h);

    // ========================================
    // 步骤 4: 提取像素数据
    // ========================================
    // 从 Canvas 中获取矩形区域的像素数据
    // 返回 ImageData 对象，其中 data 是 Uint8ClampedArray
    // 像素数据格式: [R, G, B, A, R, G, B, A, ...]
    const imgData = imgCtx.getImageData(0, 0, w, h);
    const pixels = imgData.data;  // 像素数据数组，每 4 个元素代表一个像素的 RGBA
    
    // ========================================
    // 步骤 5: 计算灰度值直方图
    // ========================================
    // 创建长度为 256 的 Uint32Array，用于存储直方图
    // 索引 0-255 代表灰度值，值代表该灰度值的出现次数
    const histStat = new Uint32Array(256);
    
    // 初始化灰度值范围的追踪变量
    let minGray = 255,  // 最小灰度值 (初始化为最大值 255)
        maxGray = 0;    // 最大灰度值 (初始化为最小值 0)

    // 遍历所有像素数据 (每次循环处理 4 个字节，即一个像素)
    const len = pixels.length;
    for (let i = 0; i < len; i += 4) {
      // 标准灰度值转换公式
      // Gray = R * 0.299 + G * 0.587 + B * 0.114
      // - pixels[i]   : 红色分量 (R) [0-255]
      // - pixels[i+1] : 绿色分量 (G) [0-255]
      // - pixels[i+2] : 蓝色分量 (B) [0-255]
      // - pixels[i+3] : Alpha 分量 (透明度)，本处不需要
      const gray = Math.round(
        pixels[i] * 0.299 +      // 红色: 权重 0.299
        pixels[i+1] * 0.587 +    // 绿色: 权重 0.587 (最高，人眼最敏感)
        pixels[i+2] * 0.114      // 蓝色: 权重 0.114
      );
      
      // 该灰度值的计数 +1
      histStat[gray]++;
      
      // 更新最小和最大灰度值
      if (gray < minGray) minGray = gray;
      if (gray > maxGray) maxGray = gray;
    }

    // ========================================
    // 步骤 6: 计算直方图统计量
    // ========================================
    let statSum = 0,    // 统计的像素总数
        maxCount = 0,   // 最高频数 (某个灰度值出现的最多次数)
        peakGray = 0;   // 众数灰度值 (出现次数最多的灰度值)

    // 遍历所有灰度值 (0-255)
    for (let i = 0; i < 256; i++) {
      // 累加所有灰度值的计数 (应该等于总像素数)
      statSum += histStat[i];
      
      // 找出出现次数最多的灰度值
      if (histStat[i] > maxCount) {
        maxCount = histStat[i];  // 更新最高频数
        peakGray = i;            // 更新众数灰度值
      }
    }

    // 返回计算结果对象
    return {
      histStat,           // 直方图数据数组 (Uint32Array[256])
      totalPixel,         // 图片总像素数
      statSum,            // 统计的像素总数
      minGray,            // 最小灰度值
      maxGray,            // 最大灰度值
      peakGray,           // 众数 (出现最频繁的灰度值)
      maxCount            // 最高频数
    };
  },

  /**
   * 绘制灰度直方图图表
   * 
   * @description 在 Canvas 上绘制灰度值的分布直方图
   *              每条竖线代表一个灰度值，高度代表该灰度值的出现频率
   * 
   * 绘图原理:
   * - Canvas 宽度: 256 像素 (对应 256 个灰度值)
   * - Canvas 高度: 100 像素 (用于显示频率)
   * - 白色背景: RGB(255, 255, 255)
   * - 黑色直方图条: RGB(0, 0, 0)
   * - 每条竖线宽度: 1 像素
   * 
   * @param {Uint32Array} histStat - 直方图数据数组 (长度 256)
   *                                索引表示灰度值，值表示出现次数
   * @param {number} maxCount - 最高频数 (用于归一化高度计算)
   * @returns {Promise<void>}
   */
  async drawHistogram(histStat, maxCount) {
    // ========================================
    // 步骤 1: 获取显示用的 Canvas 节点
    // ========================================
    // 等待直方图卡片渲染完成后获取 Canvas 节点
    // 这是异步操作，因为 setData 之后需要一点时间 DOM 才能更新
    const displayCanvasNode = await new Promise((resolve) => {
      const q = this.createSelectorQuery();
      q.select('#displayCanvas')
        .fields({ node: true })
        .exec(res => resolve(res[0]?.node));
    });

    // 检查 Canvas 节点是否成功获取
    if (!displayCanvasNode) return;

    // ========================================
    // 步骤 2: 初始化 Canvas 环境
    // ========================================
    const canvas = displayCanvasNode;
    const ctx = canvas.getContext('2d');  // 获取 2D 绘图上下文
    
    // 设置 Canvas 尺寸
    canvas.width = 256;   // 宽度: 256 像素 (对应 256 个灰度值)
    canvas.height = 100;  // 高度: 100 像素 (显示频率)

    // ========================================
    // 步骤 3: 绘制白色背景
    // ========================================
    // 设置填充颜色为白色
    ctx.fillStyle = "#ffffff";
    
    // 填充整个 Canvas 为白色背景
    // 参数: (x, y, 宽度, 高度)
    ctx.fillRect(0, 0, 256, 100);

    // ========================================
    // 步骤 4: 绘制直方图条形
    // ========================================
    // 设置填充颜色为黑色
    ctx.fillStyle = "#000000";
    
    // 开始路径
    ctx.beginPath();
    
    // 遍历所有 256 个灰度值
    for (let grayVal = 0; grayVal < 256; grayVal++) {
      // 计算该灰度值的条形高度
      // 公式: (该灰度值的计数 / 最高计数) * 100
      // 这样做到归一化，使最高的条达到 100 像素
      const barHeight = maxCount === 0 ? 0 : Math.floor((histStat[grayVal] / maxCount) * 100);
      
      // 只绘制高度 > 0 的条形 (优化：避免绘制高度为 0 的条)
      if (barHeight > 0) {
        // 添加矩形到路径
        // 参数: (x坐标, y坐标, 宽度, 高度)
        // - x: grayVal (0-255) 对应灰度值
        // - y: 100 - barHeight (从底部向上绘制)
        // - width: 1 (每条竖线的宽度为 1 像素)
        // - height: barHeight (条形的高度)
        ctx.rect(grayVal, 100 - barHeight, 1, barHeight);
      }
    }
    
    // 一次性填充所有路径中的矩形
    // 这比逐个填充效率更高 (减少绘图操作次数)
    ctx.fill();
  }
});
