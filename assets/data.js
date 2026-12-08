/* 珠海航展 · 2026 官方场地图真实布局版
   布局依据：用户提供的第十六届中国航展官方场地图（2026.12.07-13）
   1 world unit = 4.8 m
*/
window.AIRSHOW_DATA = {
  "meta": {
    "title": "珠海航展 · 2026 真实布局导览",
    "edition": "第十六届中国航展 · 2026.12.07-13",
    "coordinates": "22.0°N / 113.4°E",
    "disclaimer": "展馆布局依据用户提供的第十六届中国航展官方场地图与展位图重排；场地按约 83 公顷总尺度缩略，细部与展位为示意，参数与安排以现场及官方发布为准。",
    "scale": {
      "metersPerUnit": 4.8,
      "label": "官方场地图 · 真实比例缩略",
      "siteArea": "约 83 公顷",
      "indoorArea": "超 12 万㎡",
      "outdoorArea": "约 23 万㎡",
      "runway": "珠海机场跑道 4,000 m（场地图外）",
      "note": "2026 官方场地图重排；1 场景单位 ≈ 4.8 m"
    },
    "updated": "2026 官方场地图版",
    "source": "第十六届中国航展官方场地图 / 统一尺寸展位图（用户提供）"
  },
  "points": [
    {
      "id": "hall1",
      "name": "航空工业馆",
      "en": "AVIATION INDUSTRY HALL",
      "kind": "主题展馆",
      "category": "pavilion",
      "icon": "pavilion",
      "accent": "#58e6ff",
      "position": [
        -82.71,
        0,
        -7.83
      ],
      "hall": {
        "w": 16.68,
        "d": 19.61,
        "h": 4.4,
        "roof": "barrel"
      },
      "labelHeight": 12.2,
      "summary": "从隐身战机到大型运输机，一站式读懂中国航空工业的体系化跃迁。",
      "tagline": "制空 · 投送 · 旋翼，一架飞机背后的完整工业体系",
      "desc": "1号馆以航空工业集团为核心，集中展示战斗机、运输机、直升机、无人机与机载系统的协同。这里常是新机型、新概念首秀的舞台，建议先看整机轮廓，再研究进气道、起落架与弹舱细节。",
      "stats": [
        {
          "k": "主题",
          "v": "制空 · 投送"
        },
        {
          "k": "重点",
          "v": "整机谱系"
        },
        {
          "k": "区域",
          "v": "1号馆"
        }
      ],
      "highlights": [
        "歼击机、运输机与直升机同场对照",
        "机载武器与航电系统剖面",
        "航空工业最新概念模型与首发展项"
      ],
      "zone": "中央展区 · 1号馆",
      "camera": {
        "radius": 90,
        "phi": 1.03,
        "theta": 0.18
      }
    },
    {
      "id": "hall2",
      "name": "中国电科馆",
      "en": "CETC ELECTRONICS HALL",
      "kind": "主题展馆",
      "category": "pavilion",
      "icon": "pavilion",
      "accent": "#6ea8ff",
      "position": [
        -65.73,
        0,
        -7.83
      ],
      "hall": {
        "w": 14.66,
        "d": 19.61,
        "h": 4.2,
        "roof": "fins"
      },
      "labelHeight": 11.8,
      "summary": "雷达、电子战、指挥控制与航电系统，把“看不见的战场”摊开给你看。",
      "tagline": "感知 · 链接 · 决策，电子信息的作战底座",
      "desc": "2号馆集中呈现中国电科在预警探测、电子对抗、指挥控制、通信导航与低空管理方面的系统能力。展项以雷达阵面、指控方舱、数据链和体系沙盘为主，适合从“发现—识别—决策—打击”的链路去理解。",
      "stats": [
        {
          "k": "主题",
          "v": "电子信息"
        },
        {
          "k": "重点",
          "v": "雷达 / 指控"
        },
        {
          "k": "区域",
          "v": "2号馆"
        }
      ],
      "highlights": [
        "相控阵雷达与预警探测",
        "电子战与指挥控制体系",
        "低空管理与数据链沙盘"
      ],
      "zone": "中央展区 · 2号馆",
      "camera": {
        "radius": 90,
        "phi": 1.03,
        "theta": 0.18
      }
    },
    {
      "id": "hall3",
      "name": "民航产业馆",
      "en": "CIVIL AVIATION HALL",
      "kind": "主题展馆",
      "category": "pavilion",
      "icon": "pavilion",
      "accent": "#f6c96b",
      "position": [
        -50.07,
        0,
        -7.83
      ],
      "hall": {
        "w": 14.26,
        "d": 19.61,
        "h": 4.1,
        "roof": "wedge"
      },
      "labelHeight": 11.6,
      "summary": "从国产大飞机到机场运行，看清一条民航产业链如何起飞。",
      "tagline": "国产大飞机 · 航线 · 维修 · 机场",
      "desc": "3号馆聚焦民航运输、国产民机、航空公司和航空维修。C919、C909、ARJ21等国产民机与机载设备、MRO、机场运行系统同场呈现，是理解中国民航产业协同的一站。",
      "stats": [
        {
          "k": "主题",
          "v": "民航运输"
        },
        {
          "k": "重点",
          "v": "国产民机"
        },
        {
          "k": "区域",
          "v": "3号馆"
        }
      ],
      "highlights": [
        "C919 / C909 国产民机谱系",
        "航空维修与机载设备",
        "机场运行与智慧民航"
      ],
      "zone": "中央展区 · 3号馆",
      "camera": {
        "radius": 90,
        "phi": 1.03,
        "theta": 0.18
      }
    },
    {
      "id": "hall4",
      "name": "航空航天馆",
      "en": "AVIATION & AEROSPACE HALL",
      "kind": "主题展馆",
      "category": "pavilion",
      "icon": "pavilion",
      "accent": "#7dffc4",
      "position": [
        -34.46,
        0,
        -7.83
      ],
      "hall": {
        "w": 14.56,
        "d": 19.61,
        "h": 5.2,
        "roof": "glass"
      },
      "labelHeight": 13,
      "summary": "主展馆：从大气层内到大气层外，一条完整的航空航天叙事线。",
      "tagline": "主展馆 · 空天一体",
      "desc": "4号馆是航空航天馆的核心展馆，串联航空器、航天器、商业航天与未来空天概念。展项跨度大、首发多，建议留出最多时间；开幕式与主场活动也在这条中轴线上展开。",
      "stats": [
        {
          "k": "主题",
          "v": "空天一体"
        },
        {
          "k": "重点",
          "v": "主展馆"
        },
        {
          "k": "区域",
          "v": "4号馆"
        }
      ],
      "highlights": [
        "航空航天主展线与首发展项",
        "商业航天与未来空天概念",
        "开幕式与主场活动区域"
      ],
      "zone": "中央展区 · 4号馆",
      "camera": {
        "radius": 90,
        "phi": 1.03,
        "theta": 0.18
      }
    },
    {
      "id": "hall5",
      "name": "国家展团馆",
      "en": "NATIONAL PAVILIONS",
      "kind": "主题展馆",
      "category": "pavilion",
      "icon": "globe",
      "accent": "#ff8fcb",
      "position": [
        -18.95,
        0,
        -7.83
      ],
      "hall": {
        "w": 14.05,
        "d": 19.61,
        "h": 4.2,
        "roof": "barrel"
      },
      "labelHeight": 11.8,
      "summary": "一张展馆里的“世界地图”，看全球航空产业链如何在中国航展交汇。",
      "tagline": "国际展团 · 全球供应链",
      "desc": "5号馆集中呈现国家展团与国际企业，覆盖整机、发动机、材料、机载系统与航空服务。沙特、法国、美国、意大利等展团与全球供应商在这里同场，是观察国际航空市场风向的窗口。",
      "stats": [
        {
          "k": "主题",
          "v": "国际展团"
        },
        {
          "k": "重点",
          "v": "全球供应链"
        },
        {
          "k": "区域",
          "v": "5号馆"
        }
      ],
      "highlights": [
        "多国国家展团与旗舰企业",
        "国际航空供应链对接",
        "跨境合作与市场发布"
      ],
      "zone": "中央展区 · 5号馆",
      "camera": {
        "radius": 90,
        "phi": 1.03,
        "theta": 0.18
      }
    },
    {
      "id": "hall6",
      "name": "航空航天配套馆",
      "en": "AEROSPACE SUPPLY CHAIN",
      "kind": "主题展馆",
      "category": "pavilion",
      "icon": "pavilion",
      "accent": "#b79bff",
      "position": [
        -3.84,
        0,
        -7.83
      ],
      "hall": {
        "w": 13.75,
        "d": 19.61,
        "h": 4.3,
        "roof": "ribbon"
      },
      "labelHeight": 11.8,
      "summary": "一架飞机由数百万个零件组成，这里展示的是“看不见的冠军”。",
      "tagline": "材料 · 发动机 · 机载 · 维修",
      "desc": "6号馆聚焦航空航天配套体系：高温合金、复合材料、精密制造、航电、发动机与维修服务。与整机馆对照参观，更容易理解一架飞机背后的供应链与工业基础。",
      "stats": [
        {
          "k": "主题",
          "v": "配套供应链"
        },
        {
          "k": "重点",
          "v": "材料 / 机载"
        },
        {
          "k": "区域",
          "v": "6号馆"
        }
      ],
      "highlights": [
        "航空材料与精密制造",
        "发动机、机载与维修服务",
        "专精特新与产业配套"
      ],
      "zone": "中央展区 · 6号馆",
      "camera": {
        "radius": 90,
        "phi": 1.03,
        "theta": 0.18
      }
    },
    {
      "id": "hall7",
      "name": "航天科技馆",
      "en": "SPACE TECHNOLOGY HALL",
      "kind": "主题展馆",
      "category": "pavilion",
      "icon": "space",
      "accent": "#f1a766",
      "position": [
        10.61,
        0,
        -7.83
      ],
      "hall": {
        "w": 12.74,
        "d": 19.61,
        "h": 4.5,
        "roof": "solar"
      },
      "labelHeight": 12,
      "summary": "从空间站到月球与火星，抬头看中国航天的下一站。",
      "tagline": "火箭 · 空间站 · 深空探测",
      "desc": "7号馆以航天科技集团为核心，集中展示运载火箭、空间站、探月探火、卫星应用与商业航天。模型尺度大、信息密度高，建议按“进入空间—利用空间—探索深空”的顺序参观。",
      "stats": [
        {
          "k": "主题",
          "v": "航天科技"
        },
        {
          "k": "重点",
          "v": "火箭 / 深空"
        },
        {
          "k": "区域",
          "v": "7号馆"
        }
      ],
      "highlights": [
        "长征系列运载火箭家族",
        "空间站与深空探测展项",
        "卫星应用与商业航天"
      ],
      "zone": "中央展区 · 7号馆",
      "camera": {
        "radius": 90,
        "phi": 1.03,
        "theta": 0.18
      }
    },
    {
      "id": "hall8",
      "name": "兵器馆",
      "en": "DEFENCE HALL",
      "kind": "主题展馆",
      "category": "pavilion",
      "icon": "defense",
      "accent": "#ff9b6a",
      "position": [
        -77.6,
        0,
        -30.06
      ],
      "hall": {
        "w": 25.88,
        "d": 12.54,
        "h": 5,
        "roof": "fortress"
      },
      "labelHeight": 12.8,
      "summary": "地面装备、防空反导与智能弹药，一座“陆战与防务”的硬核展馆。",
      "tagline": "地面装备 · 防空反导 · 智能弹药",
      "desc": "8号馆是中国兵器馆，集中展示地面作战平台、防空反导、无人作战与智能弹药。室外动态演示区与馆内装备形成联动，建议结合场地演示一起看。",
      "stats": [
        {
          "k": "主题",
          "v": "防务装备"
        },
        {
          "k": "重点",
          "v": "地面 / 防空"
        },
        {
          "k": "区域",
          "v": "8号馆"
        }
      ],
      "highlights": [
        "主战坦克与轮式装备",
        "防空反导与智能弹药",
        "无人作战与动态演示"
      ],
      "zone": "北展区 · 8号馆",
      "camera": {
        "radius": 96,
        "phi": 1.03,
        "theta": 0.2
      }
    },
    {
      "id": "hall9",
      "name": "无人系统馆",
      "en": "UNMANNED SYSTEMS HALL",
      "kind": "主题展馆",
      "category": "pavilion",
      "icon": "uav",
      "accent": "#7dffc4",
      "position": [
        72.85,
        0,
        -3.79
      ],
      "hall": {
        "w": 15.97,
        "d": 15.57,
        "h": 4,
        "roof": "fins"
      },
      "labelHeight": 11.2,
      "summary": "无人机、无人船、无人车与低空经济，一套“无人系统”的完整生态。",
      "tagline": "无人系统 · 低空经济",
      "desc": "9号馆聚焦无人系统与低空经济，覆盖无人机、无人船、无人车、任务载荷与运行管理。展项从整机到数据链、从物流到应急，呈现无人装备进入日常生活的路径。",
      "stats": [
        {
          "k": "主题",
          "v": "无人系统"
        },
        {
          "k": "重点",
          "v": "无人机 / 低空"
        },
        {
          "k": "区域",
          "v": "9号馆"
        }
      ],
      "highlights": [
        "多旋翼、固定翼与复合翼无人机",
        "无人船与地面无人平台",
        "低空物流、应急与运行管理"
      ],
      "zone": "通航展区 · 9号馆",
      "camera": {
        "radius": 78,
        "phi": 1.03,
        "theta": 0.45
      }
    },
    {
      "id": "hall10",
      "name": "海事及装备馆",
      "en": "MARITIME & EQUIPMENT",
      "kind": "主题展馆",
      "category": "pavilion",
      "icon": "pavilion",
      "accent": "#5fd6e8",
      "position": [
        72.85,
        0,
        16.17
      ],
      "hall": {
        "w": 15.97,
        "d": 22.14,
        "h": 4.5,
        "roof": "barrel"
      },
      "labelHeight": 11.8,
      "summary": "从海上救援到港口装备，看航空与海事如何在同一片海天协同。",
      "tagline": "海事 · 救援 · 港口装备",
      "desc": "10号馆围绕海事安全、海上救援、港口与海洋装备展开，与无人船、直升机和水上飞机展项形成呼应。这里适合关注通航、应急救援与海洋经济的观众。",
      "stats": [
        {
          "k": "主题",
          "v": "海事装备"
        },
        {
          "k": "重点",
          "v": "救援 / 港口"
        },
        {
          "k": "区域",
          "v": "10号馆"
        }
      ],
      "highlights": [
        "海上救援与通航服务",
        "港口与海洋工程装备",
        "直升机、水上飞机协同"
      ],
      "zone": "通航展区 · 10号馆",
      "camera": {
        "radius": 78,
        "phi": 1.03,
        "theta": 0.45
      }
    },
    {
      "id": "hall11",
      "name": "装备及行业组团馆",
      "en": "EQUIPMENT & INDUSTRY PAVILIONS",
      "kind": "主题展馆",
      "category": "pavilion",
      "icon": "pavilion",
      "accent": "#b79bff",
      "position": [
        72.85,
        0,
        35.11
      ],
      "hall": {
        "w": 15.97,
        "d": 13.55,
        "h": 4.1,
        "roof": "ribbon"
      },
      "labelHeight": 11.4,
      "summary": "省市展团、军工配套与行业新势力，在主展区的边缘汇成一条产业带。",
      "tagline": "行业组团 · 军工配套 · 地方展团",
      "desc": "11号馆集中呈现省市展团、军工配套与行业新势力，覆盖电子、材料、测试、保障装备与专业服务。适合寻找供应链伙伴、了解区域航空产业布局的观众。",
      "stats": [
        {
          "k": "主题",
          "v": "行业组团"
        },
        {
          "k": "重点",
          "v": "配套 / 地方"
        },
        {
          "k": "区域",
          "v": "11号馆"
        }
      ],
      "highlights": [
        "省市航空产业展团",
        "军工电子与测试保障",
        "专精特新企业组团"
      ],
      "zone": "通航展区 · 11号馆",
      "camera": {
        "radius": 78,
        "phi": 1.03,
        "theta": 0.45
      }
    },
    {
      "id": "j20",
      "name": "歼-20 威龙",
      "en": "J-20 STEALTH FIGHTER",
      "kind": "第五代隐身战斗机",
      "category": "aircraft",
      "icon": "jet",
      "accent": "#9cecff",
      "position": [
        -89.48,
        0,
        14.15
      ],
      "model": "j20",
      "heading": 0.22,
      "scale": 1.12,
      "labelHeight": 4.2,
      "summary": "鸭式布局、隐身外形与体系作战能力，是中国空军的一张名片。",
      "tagline": "威龙 · 第五代隐身战斗机",
      "desc": "歼-20以鸭式气动布局、双发和隐身设计著称，2011年首飞，2016年在珠海航展首次公开亮相。航展现场可通过飞行表演观察其大迎角机动与编队动作；具体展示内容以当届安排为准。",
      "stats": [
        {
          "k": "机长",
          "v": "20.3 m"
        },
        {
          "k": "翼展",
          "v": "13.0 m"
        },
        {
          "k": "首飞",
          "v": "2011"
        }
      ],
      "highlights": [
        "隐身外形与内置弹舱概念",
        "大迎角机动与多机编队",
        "中国第五代战机的代表型号"
      ],
      "zone": "军方静展区 · 西侧",
      "camera": {
        "radius": 26,
        "phi": 1,
        "theta": 2.52
      },
      "real": {
        "length": 20.3,
        "span": 13
      },
      "scaleNote": "按真实尺度缩略"
    },
    {
      "id": "j35a",
      "name": "歼-35A",
      "en": "J-35A STEALTH FIGHTER",
      "kind": "隐身多用途战斗机",
      "category": "aircraft",
      "icon": "jet",
      "accent": "#7bd4ff",
      "position": [
        -74.32,
        0,
        12.13
      ],
      "model": "j35",
      "heading": -0.14,
      "scale": 1,
      "labelHeight": 4.2,
      "summary": "2024年首次公开亮相的国产隐身战斗机，是航展最受关注的新面孔之一。",
      "tagline": "海天新锐 · 隐身多用途",
      "desc": "歼-35A以隐身、多用途为关键词，采用双发与内置弹舱设计。2024年第十五届中国航展上首次公开亮相并进行飞行展示，标志着中国隐身战机家族再添新成员。它与歼-20同场，构成了高低搭配的新图景。",
      "stats": [
        {
          "k": "机长",
          "v": "约 17.3 m"
        },
        {
          "k": "翼展",
          "v": "约 11.5 m"
        },
        {
          "k": "首次公开",
          "v": "2024"
        }
      ],
      "highlights": [
        "首次公开飞行展示",
        "隐身外形与双发布局",
        "与歼-20同场亮相"
      ],
      "zone": "军方静展区 · 西侧",
      "camera": {
        "radius": 24,
        "phi": 1,
        "theta": 2.52
      },
      "real": {
        "length": 17.3,
        "span": 11.5
      },
      "scaleNote": "按真实尺度缩略"
    },
    {
      "id": "y20",
      "name": "运-20 鲲鹏",
      "en": "Y-20 STRATEGIC LIFTER",
      "kind": "大型运输机",
      "category": "aircraft",
      "icon": "transport",
      "accent": "#e3c28b",
      "position": [
        -38.95,
        0,
        19.2
      ],
      "model": "y20",
      "heading": 0.18,
      "scale": 1.3,
      "labelHeight": 4.2,
      "summary": "能把主战装备与救援物资跨洲投送的大国重器。",
      "tagline": "鲲鹏 · 大型战略运输机",
      "desc": "运-20是中国自主研制的大型运输机，2013年首飞，被昵称为“鲲鹏”。它采用上单翼、T形尾翼与宽体货舱，可执行战略投送、人道救援等任务。航展现场巨大的机身与货舱常是观众拍照的焦点。",
      "stats": [
        {
          "k": "机长",
          "v": "47 m"
        },
        {
          "k": "翼展",
          "v": "50 m"
        },
        {
          "k": "首飞",
          "v": "2013"
        }
      ],
      "highlights": [
        "宽体货舱与装载能力",
        "短距起降现场展示",
        "运油-20等衍生型号"
      ],
      "zone": "军方静展区 · 中央",
      "camera": {
        "radius": 36,
        "phi": 1,
        "theta": 2.52
      },
      "real": {
        "length": 47,
        "span": 50
      },
      "scaleNote": "按真实尺度缩略"
    },
    {
      "id": "ag600",
      "name": "AG600 鲲龙",
      "en": "AG600 AMPHIBIAN",
      "kind": "大型水陆两栖飞机",
      "category": "aircraft",
      "icon": "seaplane",
      "accent": "#f2cf72",
      "position": [
        -8.64,
        0,
        21.22
      ],
      "model": "ag600",
      "heading": -0.3,
      "scale": 1.14,
      "labelHeight": 4.2,
      "summary": "从珠海总装下线的水陆两栖飞机，把机场与海面都变成跑道。",
      "tagline": "鲲龙 · 会游泳的大飞机",
      "desc": "AG600“鲲龙”是中国自主研制的大型水陆两栖飞机，2017年在珠海首飞，主要用于森林灭火、海上救援与海洋监测。它能在水面起降并快速汲水，是一台名副其实的“会游泳的大飞机”。",
      "stats": [
        {
          "k": "机长",
          "v": "36.9 m"
        },
        {
          "k": "翼展",
          "v": "38.8 m"
        },
        {
          "k": "首飞",
          "v": "2017"
        }
      ],
      "highlights": [
        "船型机身与水面起降",
        "投水灭火任务演示",
        "珠海本地研发制造"
      ],
      "zone": "航空工业静展 · 南侧",
      "camera": {
        "radius": 30,
        "phi": 1,
        "theta": 2.52
      },
      "real": {
        "length": 36.9,
        "span": 38.8
      },
      "scaleNote": "按真实尺度缩略"
    },
    {
      "id": "c919",
      "name": "C919 国产大飞机",
      "en": "COMAC C919",
      "kind": "干线客机",
      "category": "aircraft",
      "icon": "airliner",
      "accent": "#9ac4ff",
      "position": [
        -23.8,
        0,
        20.21
      ],
      "model": "c919",
      "heading": 0.22,
      "scale": 1.16,
      "labelHeight": 4.2,
      "summary": "载着中国民航梦想的窄体客机，与它的航线网络一起出现在航展。",
      "tagline": "国产大飞机 · 从首飞到航线",
      "desc": "C919是中国自主研制的干线客机，2023年完成商业首航。它采用单通道窄体布局，面向中短程航线，座级约158—192座。航展上的客舱体验区与飞行展示，让人更直观地感受国产大飞机如何进入日常出行。",
      "stats": [
        {
          "k": "座级",
          "v": "158–192"
        },
        {
          "k": "航程",
          "v": "4,075–5,555 km"
        },
        {
          "k": "翼展",
          "v": "35.8 m"
        }
      ],
      "highlights": [
        "客舱体验与驾驶舱展示",
        "国产大飞机家族",
        "航线网络与智慧民航沙盘"
      ],
      "zone": "商用机静展 · 南侧",
      "camera": {
        "radius": 32,
        "phi": 1,
        "theta": 2.52
      },
      "real": {
        "length": 38.9,
        "span": 35.8
      },
      "scaleNote": "按真实尺度缩略"
    },
    {
      "id": "attack11",
      "name": "攻击-11",
      "en": "GJ-11 STEALTH UCAV",
      "kind": "飞翼隐身无人机",
      "category": "aircraft",
      "icon": "dronewing",
      "accent": "#89ffb1",
      "position": [
        -59.16,
        0,
        10.1
      ],
      "model": "attack11",
      "heading": 0.34,
      "scale": 0.96,
      "labelHeight": 4.2,
      "summary": "没有垂尾的飞翼布局，把“隐蔽突防”写进气动外形。",
      "tagline": "攻击-11 · 飞翼隐身无人机",
      "desc": "攻击-11采用无尾飞翼布局，强调隐身与对地、对海打击能力，2019年国庆阅兵首次公开亮相。无人作战平台正从“侦察辅助”走向“独立作战”，它与隐身战机、电子战平台的协同值得关注。",
      "stats": [
        {
          "k": "机长",
          "v": "约 12.2 m"
        },
        {
          "k": "翼展",
          "v": "约 14.4 m"
        },
        {
          "k": "首次公开",
          "v": "2019"
        }
      ],
      "highlights": [
        "飞翼隐身设计",
        "内置弹舱概念",
        "有人—无人协同作战"
      ],
      "zone": "军方静展区 · 中央",
      "camera": {
        "radius": 16,
        "phi": 1,
        "theta": 2.52
      },
      "real": {
        "length": 12.2,
        "span": 14.4
      },
      "scaleNote": "按真实尺度缩略"
    },
    {
      "id": "wingloong2",
      "name": "翼龙-2",
      "en": "WING LOONG II",
      "kind": "中空长航时无人机",
      "category": "aircraft",
      "icon": "uav",
      "accent": "#b9ff7e",
      "position": [
        21.67,
        0,
        19.2
      ],
      "model": "wingloong",
      "heading": -1.25,
      "scale": 1,
      "labelHeight": 4.2,
      "summary": "一架上天能盯住一整天，无人机让“持久在场”成为能力。",
      "tagline": "翼龙-2 · 中空长航时察打一体",
      "desc": "翼龙-2是一款中空长航时察打一体无人机，2017年首飞，广泛应用于侦察、监视与对地打击等任务。它可以挂载多种任务载荷，是现代无人机体系中“多面手”的代表，也常出现在应急救援与测绘场景。",
      "stats": [
        {
          "k": "机长",
          "v": "11 m"
        },
        {
          "k": "翼展",
          "v": "20.5 m"
        },
        {
          "k": "首飞",
          "v": "2017"
        }
      ],
      "highlights": [
        "长航时与多任务载荷",
        "多型武器挂载能力",
        "测绘、应急等民用场景"
      ],
      "zone": "无人系统静展 · 南侧",
      "camera": {
        "radius": 18,
        "phi": 1,
        "theta": 1.4
      },
      "real": {
        "length": 11,
        "span": 20.5
      },
      "scaleNote": "按真实尺度缩略"
    },
    {
      "id": "z20",
      "name": "直-20",
      "en": "Z-20 TACTICAL HELICOPTER",
      "kind": "通用战术直升机",
      "category": "aircraft",
      "icon": "heli",
      "accent": "#ffbd7c",
      "position": [
        6.52,
        0,
        16.17
      ],
      "model": "z20",
      "heading": 1.18,
      "scale": 1,
      "labelHeight": 4.2,
      "summary": "从高原到舰载，通用直升机是战场上最灵活的“搬运工”。",
      "tagline": "直-20 · 通用战术直升机",
      "desc": "直-20是中国自主研制的10吨级通用战术直升机，采用单旋翼与涵道尾桨布局，2019年首次公开亮相。它可执行人员输送、突击、救援与高原运输等任务，也是舰载直升机家族的重要平台。",
      "stats": [
        {
          "k": "机长",
          "v": "约 15 m"
        },
        {
          "k": "旋翼直径",
          "v": "16 m"
        },
        {
          "k": "公开",
          "v": "2019"
        }
      ],
      "highlights": [
        "旋翼系统与机身细节",
        "高原与舰载环境适应性",
        "多任务构型与救援吊挂"
      ],
      "zone": "航空工业静展 · 南侧",
      "camera": {
        "radius": 18,
        "phi": 1,
        "theta": -1.4
      },
      "real": {
        "length": 15,
        "span": 16
      },
      "scaleNote": "按真实尺度缩略"
    },
    {
      "id": "hq9",
      "name": "红旗-9BE",
      "en": "HQ-9BE AIR DEFENCE",
      "kind": "远程防空导弹系统",
      "category": "defense",
      "icon": "defense",
      "accent": "#ff8a5c",
      "position": [
        97,
        0,
        16.2
      ],
      "heading": -0.9,
      "labelHeight": 3,
      "summary": "一辆车，一套雷达，一张覆盖要地的防空火力网。",
      "tagline": "红旗-9BE · 远程防空导弹系统",
      "desc": "红旗-9BE是远程防空导弹系统的出口型，采用轮式底盘、垂直冷发射与相控阵雷达，可拦截多种空中目标。展区中它常与预警雷达、指挥车一同出现，呈现“探测—决策—拦截”的完整链路。",
      "stats": [
        {
          "k": "系统类型",
          "v": "远程防空"
        },
        {
          "k": "发射",
          "v": "垂直冷发射"
        },
        {
          "k": "平台",
          "v": "8×8 轮式"
        }
      ],
      "highlights": [
        "发射车与雷达车协同",
        "垂直冷发射装置细节",
        "多层防空体系沙盘"
      ],
      "zone": "地面装备演示区 · 东侧",
      "camera": {
        "radius": 18,
        "phi": 1,
        "theta": 1.35
      },
      "real": {
        "length": 12,
        "span": 3.5
      },
      "scaleNote": "按真实尺度缩略"
    },
    {
      "id": "flight",
      "name": "飞行表演空域",
      "en": "AEROBATIC SKY",
      "kind": "现场体验",
      "category": "experience",
      "icon": "show",
      "accent": "#ff7ec8",
      "position": [
        0,
        42,
        0
      ],
      "air": true,
      "action": "flight",
      "labelHeight": 9,
      "summary": "拉烟、编队、超低空通场——航展最有记忆点的声音与速度。",
      "tagline": "每天，天空都是主角",
      "desc": "飞行表演是航展最有记忆点的声音与速度。多机编队、拉烟与低空通场在展区上空展开，具体机型、场次与时刻以当届官方安排为准。",
      "stats": [
        {
          "k": "场次",
          "v": "每日多场"
        },
        {
          "k": "看点",
          "v": "多机编队"
        },
        {
          "k": "空域",
          "v": "金湾上空"
        }
      ],
      "highlights": [
        "多机编队拉烟与交叉机动",
        "隐身战机低空通场",
        "中外飞行表演队同场"
      ],
      "zone": "军方飞行展区 · 空域",
      "camera": {
        "radius": 90,
        "phi": 0.9,
        "theta": -0.28
      }
    },
    {
      "id": "entrance",
      "name": "航展之门 · 5号入口",
      "en": "MAIN GATE / ENTRANCE 5",
      "kind": "观众服务",
      "category": "experience",
      "icon": "gate",
      "accent": "#6ff7e3",
      "position": [
        79.27,
        0,
        50.52
      ],
      "labelHeight": 13,
      "summary": "从机场路与 P1 交通枢纽进入展区，主入口是开始一天探索的第一个坐标。",
      "tagline": "从这里，走进中国航展",
      "desc": "航展中心位于珠海金湾，与珠海机场相邻。建议预留至少一整天：上午先看室内展馆，午后到室外静展区看大飞机，飞行表演按当天时刻表提前占位。带好防晒、饮水与舒适鞋，场馆之间步行距离不小。",
      "stats": [
        {
          "k": "方位",
          "v": "珠海金湾"
        },
        {
          "k": "动线",
          "v": "入口→中轴→馆区"
        },
        {
          "k": "建议",
          "v": "预留一天"
        }
      ],
      "highlights": [
        "中央大道与主题展馆",
        "室外静展大飞机",
        "飞行表演时刻表与观演区"
      ],
      "zone": "P1 交通枢纽 · 5号入口",
      "camera": {
        "radius": 55,
        "phi": 0.94,
        "theta": 0.3
      }
    }
  ],
  "filters": [
    {
      "id": "all",
      "label": "全部"
    },
    {
      "id": "pavilion",
      "label": "展馆"
    },
    {
      "id": "aircraft",
      "label": "飞行器"
    },
    {
      "id": "defense",
      "label": "防务"
    },
    {
      "id": "experience",
      "label": "体验"
    }
  ]
};
