import {defineConfig} from 'vitepress'
import {groups,repo,site} from './nav.mjs'
function locale(i){
 const pre=i?'/en/':'/'
 const sidebar=groups.map(g=>({text:g[i],collapsed:false,items:g[2].map(p=>({text:p[i+1],link:pre+p[0]}))}))
 return {label:i?'English':'简体中文',lang:i?'en-US':'zh-CN',link:pre,description:i?'Connect Bilibili events to visual blueprints and OBS overlays.':'LiveWeave 本地直播互动工作台使用手册。连接哔哩哔哩、编排蓝图并在 OBS 展示互动结果。',themeConfig:{
 nav:[...sidebar.slice(0,4).map(g=>({text:g.text,items:g.items})),{text:i?'Support':'帮助',items:sidebar[4].items},{text:i?'Download':'下载',link:repo+'/releases/latest'}],
 sidebar,outline:{level:[2,3],label:i?'On this page':'本页目录'},docFooter:{prev:i?'Previous':'上一篇',next:i?'Next':'下一篇'},editLink:{pattern:repo+'/edit/main/docs/:path',text:i?'Edit this page':'在 GitHub 编辑此页'},
 sidebarMenuLabel:i?'Menu':'目录',returnToTopLabel:i?'Back to top':'返回顶部',langMenuLabel:i?'Language':'切换语言',darkModeSwitchLabel:i?'Theme':'切换主题',
 footer:{message:i?'LiveWeave · Livestream automation by z2bguoguo':'LiveWeave · 直播互动工作台　/　z2bguoguo'}
 }}
}
export default defineConfig({
 title:'LiveWeave',base:'/LiveWeave/',head:[['link',{rel:'icon',href:'/LiveWeave/mark.svg'}]],
 sitemap:{hostname:site},
 locales:{root:locale(0),en:locale(1)},
 themeConfig:{logo:'/mark.svg',socialLinks:[{icon:'github',link:repo}],
 search:{provider:'local',options:{locales:{root:{translations:{button:{buttonText:'搜索文档',buttonAriaLabel:'搜索'},modal:{noResultsText:'未找到相关内容',resetButtonTitle:'清空',footer:{selectText:'选择',navigateText:'切换',closeText:'关闭'}}}}}}}}
})
