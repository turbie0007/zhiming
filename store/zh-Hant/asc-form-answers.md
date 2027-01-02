# App Store Connect 表單答案對照（iOS 1.0.0 build 3）

更新日期：2027-01-02
來源：`listing.json`／`listing-copy.md`（繁中文案）、`PRIVACY-DECLARATIONS.md`（隱私申報）、已上傳 archive。
現況：**2027-01-02 22:20 已送出審查**，`npm run asc:status` 讀回 `appVersionState=WAITING_FOR_REVIEW`、`releaseType=AFTER_APPROVAL`（核准即自動上架，不必再按釋放）；送審前所有欄位皆由 CLI／網頁完成，詳見第七節。ASC 記錄名稱**知命－八字排盤**、bundle `top.turbie.zhiming`；build 1.0.0 (3) **已上傳並掛到版本 1.0**（2027-01-02 12:59 以 `xcodebuild -exportArchive` 直送，13:01 `processingState=VALID`，13:14 `npm run asc:attach -- --apply` 掛版成功；到期 2027-04-01）；build 1.0.0 (2) 為 2026-11-28 已上傳的舊資產版本，不要選。
上傳與核對改用 CLI，不必再靠 Organizer：`npm run asc:upload -- --dry-run` 先看會送哪個 archive，去掉 `--dry-run` 即重簽並上傳；`npm run asc:attach`（加 `--apply` 才寫入）掛 build；`npm run asc:status` 查 processing 與是否已掛版；`npm run asc:fill`（加 `--apply`）寫入繁中的 Promotional Text／Description／Keywords／Support／Marketing URL 與 Copyright。**已以 `asc:fill --apply` 寫入完畢**：`zh-Hant` 五個文字欄位與 copyright `2026 Wang Jen Lim` 皆與 `listing.json` 一致（再跑 dry run 顯示 already matches）。App Review 紀錄**已於 2027-01-02 建立**（`npm run asc:fill -- --review-last Lim --review-phone "<+國碼 號碼>" --apply`；電話由使用者另行提供、**不寫進 repo**，讀回確認 `Andirew Lim／vapourware@hotmail.com／+60…`、`demoAccountRequired=false`、notes 686 字）。`npm run asc:shots`（加 `--apply`）走上新的 App Asset Library 流程上傳截圖並掛到 locale，**12 張已於 2027-01-02 完成**；舊的 `appScreenshotSets` 端點已淘汰且列舉裡沒有 6.3／13 吋尺寸，別再試著用它上傳。`npm run asc:setup`（加 `--apply`）寫 Secondary Category、年齡問卷與兩個 locale 的 Privacy Policy URL（三者皆已於 2027-01-02 寫入）。**App Privacy 申報與 Add for Review 這兩步沒有可用 API**，見下一行核對結果。ASC API key 需 **App Manager** 角色才能掛版（Developer 角色讀得到、寫入會 403）；憑證與 key 放在 repo 外的 `~/.zhiming-asc/`，目前用 `572L7269NU`。
2027-01-02 以 App Manager 金鑰重讀 API，更正前一版的判斷並補上實測邊界：
1. **Primary Language 已經是 `zh-Hant`**（`GET /v1/apps/{id}` 的 `primaryLocale`＝`zh-Hant`），不用改；`Content Rights` 已是 `DOES_NOT_USE_THIRD_PARTY_CONTENT`、`Made for Kids` false。名稱為空的判斷也錯了——名稱／副標題在 `appInfoLocalizations`，兩邊都已是「知命－八字排盤／觀四柱五行，循節氣讀懂命盤」；`en-US` 的版本欄位仍全空（不影響送審，因為主要語言是繁中）。
2. **年齡問卷可用 API 填**（App Manager 角色可寫）：`npm run asc:setup -- --apply` 已把 26 題全答「無」並寫入成功（讀回 26/26 answered、0 non-"no"）。注意規格：`advertising／datingAndRelationships／gambling／healthOrWellnessTopics／lootBox／messagingAndChat／parentalControls／ageAssurance／sharedLocation／socialMedia／socialMediaAgeRestricted／unrestrictedWebAccess／userGeneratedContent` 是 **boolean**，其餘（暴力、性、髒話、賭博模擬、槍械、醫療、酒精、恐怖、競賽等）是 **`NONE`／`INFREQUENT_OR_MILD`／`FREQUENT_OR_INTENSE` 字串**，而且一次 PATCH 必須把所有題一起送，否則回 `ENTITY_ERROR.ATTRIBUTE.REQUIRED`。
3. **App Privacy 沒有 API**：`POST/GET /v1/dataProtectionDeclarations` 回 `404 NOT_FOUND: The path provided does not match a defined resource type`，`/v1/apps/{id}/relationships/dataProtectionDeclarations` 回 `PATH_ERROR: relationship does not exist`，`/v1/dataPrivacyLabels`、`/v1/dataPrivacyChoices` 亦 404——Apple 已把那組 beta 端點移除。**只能在 App Store Connect 網頁做**（App 隱私權 → 選「否，我們不會從此 App 收集資料」→ 追蹤「否」→ 儲存 → **Publish**）。
4. 類別：**兩個都已設好**——`primaryCategory=REFERENCE`、`secondaryCategory=EDUCATION`。寫法是 `PATCH /v1/appInfos/{id}` 帶 `relationships.secondaryCategory`（Apple 文件「Modify an app info」的用法）；**不要**用 `PATCH /v1/appInfos/{id}/relationships/secondaryCategory`，那個端點對 App Manager 金鑰回 403，害我一度以為類別只能走網頁。`npm run asc:setup -- --apply` 已寫入並讀回確認。
5. **送審（Add for Review）沒有 API**：2027-01-02 `POST /v1/appStoreVersionSubmissions` 回 `403 FORBIDDEN_ERROR: The resource 'appStoreVersionSubmissions' does not allow 'CREATE'. Allowed operation is: DELETE`，Apple 文件裡也找不到 POST 該資源的頁面（`POST-v1-appStoreVersionSubmissions` 回 404）——讀取與刪除還存在、建立已移除。**只能在網頁右上角送**（不能歸咎於 App Manager 角色，因為回的是方法不允許、不是權限不足）。
尚無送審紀錄（`appStoreVersionSubmissions` 空）。
用法：照下列欄位貼值；標「待決」者需使用者提供，不得代填虛構聯絡方式。

> 名稱已統一（2026-11-28 使用者決定）：ASC 記錄與 listing 檔皆為**知命－八字排盤**（「知命」全球被占）。

## 一、General → App Information

| 欄位 | 答案 |
| --- | --- |
| Name | 知命－八字排盤 |
| Subtitle | 觀四柱五行，循節氣讀懂命盤 |
| Primary Language | Chinese (Traditional)（✅ API 讀回 `primaryLocale=zh-Hant`，已正確） |
| Primary Category | 參考（Reference）（✅ 已是 `REFERENCE`） |
| Secondary Category | 教育（Education）——✅ 已由 `npm run asc:setup -- --apply` 寫入 |
| Content Rights（是否含第三方內容） | 否（介面與文字皆原創；引用之古籍為公共領域） |
| Privacy Policy URL | https://www.myzhiming.com/privacy/（✅ 2027-01-02 `npm run asc:setup -- --apply` 已寫入 `zh-Hant` 與 `en-US` 兩個 appInfoLocalizations；該頁實測 HTTP 200） |
| License Agreement | 維持 Apple 標準 EULA |

## 二、Pricing and Availability

- Price：**Free**。✅ 2027-01-02 已設：base United States (USD)、$0.00 全區（175 個 region 皆 0）、Tax Category＝App Store software。
- Availability：全選後**取消中國 mainland**（跳過 Security Assessment 與 AIGC 兩項申報）；繁中市場至少含 TW／HK／MO。✅ 2027-01-02 已設 **174 個 region**：China mainland＝Not Available，Taiwan／Hong Kong／Macau＝Available on App Release。
- Pre-order：不啟用。✅ 未啟用（頁面仍有「Set Up Pre-Order」連結，不點即可）。
- Apple Silicon Mac：預設「Automatic (macOS 12.0)」；Vision Pro 未特別設定。
- ⚠️ 這整節**沒有 API**：`/v1/apps/{id}/prices`、`/appAvailabilities`、`/availableTerritories` 全回 404 PATH_ERROR，只能網頁操作（路徑 `/apps/6840329396/distribution/pricing`；價格與availability 各自有向导，最後按頁面 **Save**）。

## 三、Distribution → iOS App Version 1.0

| 欄位 | 答案 |
| --- | --- |
| Promotional Text | 把時間化作四柱，把術語讀成脈絡。從公農曆排盤、格局與用神，到大運流年、命例整理與雙盤合參，知命陪你安靜研習傳統文化，把判斷留給自己。 |
| Keywords | 傳統文化,天干地支,五行十神,大運流年,真太陽時,命例管理,格局用神 |
| Support URL | https://www.myzhiming.com/about（/about 已加聯絡區塊含支援信箱；需先 push 部署） |
| Marketing URL（選填） | https://www.myzhiming.com/ |
| Copyright | 2026 Wang Jen Lim（Apple 自動加 ©） |
| What's New | 留空（首版不適用） |
| Build | **已於 2027-01-02 13:14 掛好 1.0.0 (3)**（`npm run asc:status` 顯示 `build attached: 3`；舊 build 2 的網頁資產已過期，不要改選它） |
| App Preview | 不上傳（選填） |

> ✅ 上列 Promotional Text／Keywords／Support URL／Marketing URL／Copyright 五項 **2027-01-02 已用 `npm run asc:fill -- --apply` 寫入 `zh-Hant`**，值即本檔與 `listing.json` 的內容。Name／Subtitle（在 App Information）、類別、年齡問卷、截圖、Privacy Policy URL **也全部寫完**，網頁端只剩「載入頁面確認」。
>
> ✅ 2027-01-02 已**刪除版本 1.0 的空白 `en-US` 本地化**（`DELETE /v1/appStoreVersionLocalizations/{id}`，App Manager 金鑰可做）。原因：該本地化描述／截圖／支援網址全空，ASC 送審會逐個本地化驗證而擋下（missing metadata）。刪掉後版本只剩 `zh-Hant` 一個本地化（desc 661／截圖 12），與主要語言一致。App Information 層的 `en-US`（名稱／Privacy URL）保留、不影響送審。

**Description**（純文字、661 字，直接貼）：

知命，而不認命。

知命是一款以傳統文化研習為出發點的四柱八字排盤工具。從出生日期與節氣出發，整理四柱、五行與十神的關係，讓初學者查閱術語，也讓研習者保存命例、反覆對照。

起盤有據
支援公曆與農曆輸入，含農曆閏月。可選擇「時辰未知」，也可設定晚子時是否按次日日柱計算。時間以北京時間為基準；真太陽時選項按內建城市經度與出生日均時差校正，並在命盤上標示結果。請先核對出生時間。

讀懂命盤的層次
查看四柱、日主、五行比例、十神分佈，以及格局與用神的取法說明。相關提示屬於簡化的教學性計算，供理解傳統術數的結構，不作吉凶斷定。

循時間慢慢對照
切換大運與流年，進一步查看流月、流日，對照不同時點的干支關係與神煞資訊。

把命例整理成自己的筆記
保存命盤，以資料夾、標籤與備註整理；按姓名、四柱或筆記內容搜尋。支援 JSON 匯出與匯入，方便自行備份。選擇兩張已存命盤，並置查看兩盤之間的合、沖、刑、害。

遇到術語，就停下來讀一讀
點選有說明的術語查看解釋，或走進學堂，按排盤脈絡閱讀短文。先理解記號，再回到命盤觀察。

不需登入，本機保存
排盤計算與命例儲存皆在本機完成。資料保存在本機，主動分享、匯出或系統備份可能使資料離開裝置。請妥善保管備份，並在分享前確認接收對象；移除 App 或清除儲存資料可能造成命例遺失。

使用邊界
時辰未知時，時柱、命宮與身宮會略去，起運時間按正午估算。內容僅供傳統文化研習與資訊整理，不構成醫療、法律、投資、婚戀或其他現實決策建議，也不保證任何人生結果。請勿依據排盤結果作出重大決定。

**截圖**（2027-01-01 以 web 20261171／build 3 重拍，`node scripts/store-assets/validate.mjs` PASS）：

✅ **2027-01-02 已由 `npm run asc:shots -- --apply` 上傳並掛到 `zh-Hant` 版本 1.0**，共 12 個 placement（狀態 ACTIVE，順序已按 `01-chart → 06-dark` 排好，核對方式：`GET /v1/appStoreVersionLocalizations/{id}/placements?filter[placementType]=APP_SCREENSHOT&sort=placementGroupPosition`）。走的是新的 App Asset Library 流程（`appAssetLibraryImages` reserve→upload→commit，再 `appAssetLibraryPlacements`＋ordering request），**不是**已淘汰的 `appScreenshotSets`；舊 flow 的列舉裡沒有 6.3 吋與 13 吋，無法表示這兩組尺寸。指令預設 dry run，`--device ios-iphone`／`--device ios-ipad` 可只做一組，重複執行會先比對 asset library 中同 `referenceName`＋同 `specId` 的圖片並沿用。

兩組尺寸對應（規格見 App Store Connect Help → Screenshot specifications）：

- iPhone 6.3 吋（1206×2622）＝ `IPHONE_DYNAMIC_ISLAND_MEDIUM_PROFILE`：`store/zh-Hant/native/ios-iphone/01-chart.png` … `06-dark.png`。
- iPad 13 吋（2064×2752）＝ `IPAD_13_PROFILE`：`store/zh-Hant/native/ios-ipad/01-chart.png` … `06-dark.png`（binary 為 universal，iPad 欄位必填）。
- 皆無透明通道、sRGB、1.7–1.9 MB，符合規格（`alphaAllowed=false` 的 spec 才会被匹配到）。

## 四、App Review Information

| 欄位 | 答案 |
| --- | --- |
| Sign-in required | **否**（無帳號、無需測試帳號）——✅ 已寫入 `demoAccountRequired=false` |
| Contact（姓名／Email／電話） | Andirew Lim／vapourware@hotmail.com／電話由使用者於 2027-01-02 提供並已寫入（**號碼不入 repo、不入記憶**）。2027-01-02 實測：`POST /v1/appStoreReviewDetails` 少了電話回 `ENTITY_ERROR.ATTRIBUTE.REQUIRED: You must provide a value for the attribute 'contactPhone'`，姓氏反而不是擋點；格式不對則回「The phone number must be in a valid format. Preface the phone number with '+'」。Andirew 為使用者品牌拼字（與 TikTok @andirew66 一致），非誤字 |
| Notes | ✅ 已由同一指令寫入（686 字／1801 bytes，<4000），內容即下方文字 |

**Notes**（listing 測試指引＋4.2 原生功能說明，<4000 bytes）：

本應用程式供傳統文化研習及命例整理使用，無需登入，也不需要測試帳號。姓名為選填，可全程使用虛構資料。

建議測試步驟：
1. 在排盤頁點選「載入示例」，再點選「排盤 · 觀象」。查看四柱、格局與用神、五行及十神。
2. 切換大運與流年，再選擇流月、流日。點選有說明的術語，確認可開啟解釋。
3. 回到輸入頁切換農曆，並分別測試「時辰未知」、「啟用真太陽時校正」與晚子時選項。時辰未知會略去時柱、命宮、身宮，起運時間按正午估算。
4. 保存第一張命盤；修改出生日期後再排盤、保存第二張。進入「命例」，編輯資料夾、標籤與備註，測試搜尋及「雙盤合參」。
5. 點選「導出 JSON」保存測試備份，再以「導入 JSON」選取該檔；已存在的相同命例會略過，不會重複新增。僅在已確認備份可用的測試資料上測試刪除與還原。
6. 開啟「學堂」、「關於」及「隱私政策」查看內容。

資料在本機處理與保存；主動分享、匯出或系統備份可能使資料離開裝置。原生版本的分享使用系統面板傳送命盤文字，不依賴公開命盤網址。節氣提醒為選用功能，可在「關於」開啟或關閉；啟用時會請求通知權限，實際顯示受系統設定影響。

知命是離線八字排盤工具。除網頁介面外，提供原生桌面小工具（WidgetKit，小／中尺寸）、可選的本機節氣提醒（LocalNotifications）、系統分享面板、觸覺回饋，並附隱私清單（PrivacyInfo.xcprivacy）。所有計算與資料保存都在裝置上，無帳號、無網路同步、無分析或廣告 SDK。隱私政策：https://www.myzhiming.com/privacy/。

## 五、Trust & Safety

**App Privacy**：✅ **2027-01-02 已 Publish**（網頁 `/apps/6840329396/distribution/privacy`：Get Started →「No, we do not collect data from this app」→ Save → Publish；頁面顯示「Published … by Lim Wang Jen」、Product Page Preview＝**Data Not Collected**）。
1. 資料收集：**否，我們不會從此 App 收集資料**。
2. 追蹤：**否**（無追蹤網域；`NSPrivacyTracking=false`）。
3. 資料類型逐項：不適用、免填。
4. Privacy Policy URL：https://www.myzhiming.com/privacy/
5. 帳號刪除（5.1.1(v)）：不適用（無帳號）。

**Age Rating**：問卷各項（暴力、恐怖、醫療、酒精、賭博、性、粗俗語言、毒品、unrestricted web access）皆「無」→ **4+**。✅ 2027-01-02 已用 `npm run asc:setup -- --apply` 寫入 26 題（13 個 boolean 為 false、13 個 enum 為 `NONE`），讀回 26/26 answered；請在網頁重新載入 App Information 確認顯示 4+。

**出口合規**：binary 已含 `ITSAppUsesNonExemptEncryption=false`，不需動作；若仍被問，選「僅使用豁免之標準加密」。

## 六、已決聯絡與權利資料（2026-11-28 使用者提供）

1. **supportEmail**：vapourware@hotmail.com
2. **supportUrl**：https://www.myzhiming.com/about（/about 聯絡區塊已加該信箱；push 部署後生效）
3. **審查聯絡人**：Andirew Lim／vapourware@hotmail.com／電話（2027-01-02 使用者補上姓氏與電話，紀錄已用 `asc:fill --apply` 寫入 ASC；**電話屬個人資料，只存在 App Store Connect，不寫進本 repo 與記憶**）。Andirew 為品牌拼字，非誤字
4. **Copyright**：2026 Wang Jen Lim
5. **商店名稱**：知命－八字排盤（ASC 與 listing 已統一）

## 七、填完後順序

1. **App Information** → **全部完成**：Privacy Policy URL（兩個 locale）、Primary Language、名稱／副標題、Content Rights、Primary／Secondary Category、年齡問卷（類別／問卷／Privacy URL 由 `asc:setup --apply` 寫入）。網頁端只剩載入頁面確認分級顯示 4+。
2. **Pricing and Availability** → ✅ 完成（Free／174 region、China mainland 排除；見第二節，無 API，網頁做的）。
3. **版本 1.0（語言選 Chinese (Traditional)）** → Promotional Text、Description、Keywords、Support URL、Marketing URL、Copyright 已由 `npm run asc:fill -- --apply` 寫入；截圖 12 張已由 `npm run asc:shots -- --apply` 上傳掛版並排好順序。網頁端這一段只剩複查（Build 已掛 1.0.0 (3)，不要動）。
4. **版本頁下方 App Review Information** → ✅ **已全部由 API 寫入**（2027-01-02 `npm run asc:fill -- --review-last Lim --review-phone "<號碼>" --apply`）：`demoAccountRequired=false`、Andirew Lim／支援信箱／電話、Notes 全文。網頁端開到該區確認即可（電話在本檔不留存）。
5. **App Privacy**（左側獨立頁）→ ✅ **已 Save + Publish**（Data Not Collected）。**這一步沒有 API**（見開頭第 3 點）。
6. **Add for Review** → ✅ **2027-01-02 22:20 已送出**：Draft Submission「1 Item Submitted（iOS App 1.0 · 1.0.0 (3)）」，`npm run asc:status` 讀回 `WAITING_FOR_REVIEW`。**這一步只能網頁點**（開頭第 5 點：`POST /v1/appStoreVersionSubmissions` 回不允許 CREATE）。合規問卷沒被問到（`ITSAppUsesNonExemptEncryption=false` ＋ China mainland 已排除，故 Security Assessment／AIGC 兩條只是橫幅、不擋送審）。
7. 接下來：Apple 說「最多 48 小時」，但 1 月初是年後旺季、實際可能 2–4 天。查狀態用 `npm run asc:status`（`WAITING_FOR_REVIEW` → `IN_APP_REVIEW` → `READY_FOR_SALE`）；核准後因 `releaseType=AFTER_APPROVAL` 會自動上架，無需任何動作。若被拒（最可能是 4.2 命理分際），改文字重送即可，不必重建 binary。
8. TestFlight 內部測試裝實機 QA（小工具、通知、分享）仍可並行；审查期間**不要**再改版本欄位，會被踢回 `METADATA_REJECTED`／重排佇列。
9. Android 側另依 `PRIVACY-DECLARATIONS.md` 第三節填 Play Console（upload key 建立後）。
