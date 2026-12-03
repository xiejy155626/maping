# 数据来源与许可说明

源代码的 MIT License 不覆盖以下第三方数据。以下是来源说明，不替代原发布者许可文本。

## Global Watersheds 与水文基础数据

- 直接服务：https://mghydro.com/watersheds/ ，官方 API：https://mghydro.com/watersheds/help.html 。
- 引用：Heberger, Matthew. 2022. Global Watersheds (web application).
- 查询接口：`https://mghydro.com/app/watershed_api`、`https://mghydro.com/app/upstream_rivers_api`；另用一次 flowpath_api 核查汉江下游路径。
- 响应头要求注明 Global Watersheds / https://mghydro.com；原始响应头与请求、SHA256 均在 data/raw/*.meta.json。
- API 在本项目获取时未提供独立数据版本号。页面所标 2026-12-03 是获取日期，不是观测年份。
- API 帮助页无准确性保证，使用者必须复核。服务响应头所指 `https://mghydro.com/watershed/terms.html` 在本次核验中不可访问；因此不宣称 API 输出获得了 MIT 或无条件商业再分发许可。
- MERIT Hydro 官方资料与许可：https://global-hydrodynamics.github.io/MERIT_Hydro/ 。基础产品 v1.0.1（2019），约 90 m 栅格；官方为 CC BY-NC 4.0 / ODbL 1.0 双许可。本课程为非商业教育应用；保留来源及原许可约束，不镜像整套原始栅格。
- MERIT-Basins：https://www.reachhydro.org/home/params/merit-basins 。其公开页面列有 CC BY-NC-SA 4.0 及按贡献方不同的其他许可入口。本项目只保留八个查询结果与其处理产物，不把网站通用页脚自动解释为每个 API 输出的完整许可。
- 科学引用：Yamazaki et al. (2019), *MERIT Hydro: A high-resolution global hydrography map based on latest topography datasets*, https://doi.org/10.1029/2019WR024873 。Lin et al. (2019), *Global reconstruction of naturalized river flows at 2.94 million reaches*, https://doi.org/10.1029/2019WR025287 。
- 本地处理：投影、集合计算、显示简化、坐标与河网距离检查均记录于 scripts/prepare_data.py 和 data/validation.json。派生数据保留基础数据的适用许可，不做更宽泛的二次授权。商用或大规模再分发前需自行向发布者确认。

## 自然海陆轮廓与内部行政线

Natural Earth：https://www.naturalearthdata.com/about/terms-of-use/ ，公共领域。

- 全球海陆：`https://naturalearth.s3.amazonaws.com/110m_physical/ne_110m_land.zip`，自然轮廓，无政治国家多边形。
- 一级行政区：`https://naturalearth.s3.amazonaws.com/10m_cultural/ne_10m_admin_1_states_provinces.zip`，用于国外省、州、州郡等名称、首府参照和实际空间相交；展示只保留内部行政线。解析时跳过 NULL shape。中国省级区域另用用户提供的本地文件，见下节。
- 下载压缩包与处理元数据在 data/context/。首次尝试的 50m 数据实际不含德国、埃及，已改为 10m 并验证五国均有要素；旧压缩包保留为处理历史，应用不使用。
- 图例中的行政线是一级行政管理背景，不是国界，非权威划界资料。

## 开源依赖

React、Vite、TypeScript、Turf 等依赖使用各自许可证；Leaflet 为 BSD-2-Clause。精确版本锁定于 package-lock.json。通过 npm 安装时保留各包 LICENSE。

## 真实影像与地形底图（用户反馈后的修订）

- Esri World Imagery：https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer 。服务版权字段为 Source: Esri, Vantor, Earthstar Geographics, and the GIS User Community。按在线瓦片服务显示并署名，未把 Esri 瓦片打包或批量镜像。
- Esri World Shaded Relief：https://server.arcgisonline.com/ArcGIS/rest/services/World_Shaded_Relief/MapServer ，服务返回 Copyright:(c) 2014 Esri。仅为背景，不参与面积分析。
- 本地真实背景：NASA GIBS 的 BlueMarble_ShadedRelief_Bathymetry 复合影像，通过 https://gibs.earthdata.nasa.gov/wms/epsg3857/best/wms.cgi 的标准 WMS GetMap 获取。官方访问文档：https://nasa-gibs.github.io/gibs-api-docs/gis-usage/ 。感谢 NASA Global Imagery Browse Services (GIBS), NASA/GSFC/EOSDIS。影像非实时观测；无 NASA 商标/背书声明，源数据权利按原提供者政策。
- 仅缓存全球概览、八个预设流域与三个湖泊案例的十二张有限 WMS 地图，逐个请求、成功缓存。原始 JPEG 不作艺术修改。data/basemaps/*.json 保存精确 URL、图层、EPSG:3857 BBOX、像素尺寸、获取时间、状态码、SHA256、字节与响应头。Leaflet 使用对应真实地理范围，不凭目测拉伸或假定位。
- PNG 导出包含已实际加载的 NASA 影像和可用 Esri 瓦片，保留署名。底图分辨率与显示简化都不能冒充独立的高精度定位证据。

## 命名河流、湖泊与入湖案例

Natural Earth 1:10m physical vectors，公共领域：ne_10m_lakes.zip 与 ne_10m_rivers_lake_centerlines.zip，来源 https://www.naturalearthdata.com/ 。原始文件及 SHA256、处理日期、筛选规则见 data/water-catalog/。不使用该数据的政治边界。过滤 canal 和 lake centerline，命名河流不等同完整上游河网。

入湖关系分别由 UNEP-WCMC 贝加尔湖资料、FAO 维多利亚湖资料、Water Resources Research 日内瓦湖论文支持，逐条链接与间距记录在 docs/WATER-SEARCH.md 及导出元数据。只保存引用和方法，不复制文章全文。Photon / OpenStreetMap 名称定位的在线结果遵守 OSM 来源署名与 ODbL；不是本地已核验分析几何。

## 一级行政区地图与名单

Natural Earth ADM1 States/Provinces 1:10m v5.1.1，公共领域；官方来源 https://naturalearth.s3.amazonaws.com/10m_cultural/ne_10m_admin_1_states_provinces.zip 。原 ZIP、状态、请求 URL、获取日期、响应头和 SHA256 保留在 data/admin1/。行政信息用于河流、湖面和集水区与原始行政几何的正维度相交；不按定位点猜测地区，也不把列表解释为法定权属。汉江省级参考名单依据潜江市政府公开的规划水资源论证报告（链接见 docs/ADMIN-REGIONS.md），不复制报告全文，不冒充出口的几何计算。

中国省级区域使用用户于 2026-12-04 提供的“省界.zip”。压缩包内含 `BOU2_4P` Shapefile，属性含 `ADCODE93`、`ADCODE99`，没有 `.prj`、下载页面或可确认的发布许可。原件 SHA256 为 `22f09c2308f780623a32f40c7ffc62c70224f972d39aa89d541298d70285a7f8`，解析出 33 个非空省级区域；经纬范围和汉江/长江交叉检查支持 WGS84 经纬度解释。该资料可能是较早的行政区划，来源、坐标系、完整性与授权均未得到权威确认，项目只将其作课程教学叠加和名单对照，不作标准地图、法定划界、统计或正式许可依据。上线前作者若不能补齐来源与许可，应删除该派生文件；课堂内使用也须保留页面警告。

## 城市位置参照

Natural Earth Populated Places 1:10m，公共领域。官方来源 https://naturalearth.s3.amazonaws.com/10m_cultural/ne_10m_populated_places.zip ，说明 https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-populated-places/ 。data/places/ 保留获取与处理记录，原始 .prj 为 WGS84。中文地名直接采用源字段；应用只保留源数据真实的 `country`、`admin1`、`admin1-region` 首府级别用于“卫星·行政地名”视图，不呈现国家归属、行政辖区或人口字段，也不从水体定位点推断政治归属。
