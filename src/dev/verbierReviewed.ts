import type { LiftType } from '../types/domain.ts';
import type { ListedReviewedEntry } from './listedAssessment.ts';
import { decodeLine } from './polyline.ts';
import type { ReviewedFeature } from './reviewedFeatures.ts';

// Reviewed 2026-12-28 against Televerbier's live report and the shipped graph. The report has no IDs,
// so a row is identified by its kind, sector, name and category together. Static on purpose: never
// derive this registry from a live report. Lines are encoded polylines, simplified to 2 m.

type LiftPart = readonly [mapName: string | null, type: LiftType, download: boolean, line: string];
type LiftPin = readonly [id: string, area: string, name: string, category: string, parts: readonly LiftPart[]];
const lifts: readonly LiftPin[] = [
  ["lift:4-vallees:alpage:ski-lift","4-vallees","Alpage","Ski lift",[["Alpage","platter",false,"_fxxGsdok@pf@np@"]]],
  ["lift:4-vallees:aviation:ski-lift","4-vallees","Aviation","Ski lift",[["L'Aviation","drag_lift",false,"abvxGo{lk@uHyK"]]],
  ["lift:4-vallees:bambino-i:ski-lift","4-vallees","Bambino I","Ski lift",[["Bambino 1","platter",false,"mrzxGsi~k@|CrG"]]],
  ["lift:4-vallees:bambino-ii:ski-lift","4-vallees","Bambino II","Ski lift",[["Bambino 2","platter",false,"_rzxGaj~k@|DvI"]]],
  ["lift:4-vallees:cheminee:ski-lift","4-vallees","Cheminée","Ski lift",[["Cheminée","t_bar",false,"gnzxGwo}k@bz@yO"]]],
  ["lift:4-vallees:drus:ski-lift","4-vallees","Drus","Ski lift",[["Drus","t_bar",false,"gqzxGyo|k@Iyb@"]]],
  ["lift:4-vallees:etherolla:chairlift-4-people","4-vallees","Ethérolla","Chairlift - 4 people",[["Ethérolla","chair_lift",false,"muyxG}bal@dv@n_B"]]],
  ["lift:4-vallees:gentianes:ski-lift","4-vallees","Gentianes","Ski lift",[["Gentianes","platter",false,"eshxG_eqk@fUjG"]]],
  ["lift:4-vallees:greppon-blanc-1:ski-lift","4-vallees","Greppon Blanc 1","Ski lift",[["Greppon Blanc 1","platter",false,"sosxGa~wk@}BmX]erA"]]],
  ["lift:4-vallees:inalpe:ski-lift","4-vallees","Inalpe","Ski lift",[["Inalpe","platter",false,"u_{xGox|k@zMi_@"]]],
  ["lift:4-vallees:jean-pierre:ski-lift","4-vallees","Jean-Pierre","Ski lift",[["Jean-Pierre","platter",false,"m~vxGyslk@v@{W"]]],
  ["lift:4-vallees:joc:ski-lift","4-vallees","JOC","Ski lift",[["Joc","t_bar",false,"_qzxGuhal@pJjxA"]]],
  ["lift:4-vallees:jumbo:aerial-cableway","4-vallees","Jumbo","Aerial cableway",[["Jumbo","cable_car",true,"c_gxGc`kk@_\\_|D"]]],
  ["lift:4-vallees:la-dent:ski-lift","4-vallees","La Dent","Ski lift",[["La Dent","platter",false,"}vvxGkzmk@~CmPfD{B"]]],
  ["lift:4-vallees:les-masses:chairlift-4-people","4-vallees","Les Masses","Chairlift - 4 people",[["Les Masses","chair_lift",false,"oazxGchcl@hLnwA"]]],
  ["lift:4-vallees:matze:telemixte","4-vallees","Matze","Télémixte",[["La Matze","mixed_lift",true,"qb{xGkaal@fMneA"]]],
  ["lift:4-vallees:mont-fort:aerial-cableway","4-vallees","Mont-Fort","Aerial cableway",[["Mont-Fort","cable_car",true,"w}gxGgeqk@f]{cB"]]],
  ["lift:4-vallees:muraz:ski-lift","4-vallees","Muraz","Ski lift",[["Muraz","t_bar",false,"mqyxGko`l@k@zcA?bH"]]],
  ["lift:4-vallees:novelly:chairlift-4-people","4-vallees","Novelly","Chairlift - 4 people",[["Combatseline","chair_lift",false,"ywqxG_btk@a^seB"]]],
  ["lift:4-vallees:petit-vallon:ski-lift","4-vallees","Petit Vallon","Ski lift",[["Petit Vallon","platter",false,"omzxGgial@bLvO"]]],
  ["lift:4-vallees:piccolo:ski-lift","4-vallees","Piccolo","Ski lift",[["Piccolo","platter",false,"olzxGwb_l@vDzL"]]],
  ["lift:4-vallees:prarion-plan-du-fou:cable-car","4-vallees","Prarion - Plan du Fou","Cable car",[["Prarion-Plan-du-Fou","gondola",true,"{ltxGuvlk@`t@yzA"]]],
  ["lift:4-vallees:siviez-plan-du-fou:cable-car","4-vallees","Siviez - Plan du fou","Cable car",[["Siviez","gondola",true,"sxqxGozsk@w\\dcC"]]],
  ["lift:4-vallees:tapis-de-siviez:magic-carpet","4-vallees","Tapis de Siviez","Magic Carpet",[["The Siviez Magic Carpet","magic_carpet",false,"ylqxGsdtk@PrD"]]],
  ["lift:4-vallees:theytaz-2:ski-lift","4-vallees","Theytaz 2","Ski lift",[["Theytaz 2","platter",false,"g|yxGer`l@tEboA"]]],
  ["lift:4-vallees:tortin-gentianes:aerial-cableway","4-vallees","Tortin-Gentianes","Aerial cableway",[["Tortin - Col des Gentianes","cable_car",true,"onmxGkrqk@rnD~L"]]],
  ["lift:4-vallees:tortin:chairlift-4-people","4-vallees","Tortin","Chairlift - 4 people",[["Tortin","chair_lift",true,"gvqxG_zsk@jv@dQxkAxr@"]]],
  ["lift:4-vallees:trabanta:chairlift-4-people","4-vallees","Trabanta","Chairlift - 4 people",[["Trabanta","chair_lift",false,"aqzxGcual@rOppB"]]],
  ["lift:4-vallees:tracouet:cable-car","4-vallees","Tracouet","Cable car",[["Tracouet","gondola",true,"{nzxG{`ok@hSdH`{Afg@"]]],
  ["lift:4-vallees:tsa:ski-lift","4-vallees","Tsa","Ski lift",[["Tsa","t_bar",false,"ugwxGyu{k@fV~Z"]]],
  ["lift:4-vallees:veysonnaz:cable-car","4-vallees","Veysonnaz","Cable car",[["Veysonnaz","gondola",true,"aq}xGudyk@rwA_eClEgI"]]],
  ["lift:bruson:chable-mayens-de-bruson:cable-car","bruson","Châble-Mayens de Bruson","Cable car",[["Châble - Mayens de Bruson","gondola",true,"wufxG{a`k@hpBjpB"]]],
  ["lift:bruson:grand-tsai:ski-lift","bruson","Grand-Tsai","Ski lift",[["Grand-Tsai","platter",false,"aj`xGwsyj@pHq`@tCsG"]]],
  ["lift:bruson:moay:ski-lift","bruson","Moay","Ski lift",[["Moay","platter",false,"yicxGse}j@u@dd@"]]],
  ["lift:bruson:pasay:chairlift-6-people","bruson","Pasay","Chairlift - 6 people",[["Pasay","chair_lift",false,"{ubxGmz|j@xl@vxA"]]],
  ["lift:la-tzoumaz:etablons:chairlift-2-people","la-tzoumaz","Etablons","Chairlift - 2 people",[["Les Etablons","chair_lift",false,"yzrxGqzck@dcAzm@"]]],
  ["lift:la-tzoumaz:la-tzoumaz-savoleyres:cable-car","la-tzoumaz","La Tzoumaz-Savoleyres","Cable car",[["Tzoumaz","gondola",true,"atsxG}uck@nzApy@pl@v["]]],
  ["lift:la-tzoumaz:nord:chairlift-6-people","la-tzoumaz","Nord","Chairlift - 6 people",[["Nord","chair_lift",false,"aaqxGm{ak@z_@~QjUjL"]]],
  ["lift:la-tzoumaz:piguet-galland-telemixte-planards-savoleyres:telemixte","la-tzoumaz","Piguet Galland (Télémixte Planards-Savoleyres)","Télémixte",[["TMX Savoleyres","mixed_lift",true,"e|mxGsadk@cm@f}A"]]],
  ["lift:la-tzoumaz:taillay:chairlift-4-people","la-tzoumaz","Taillay","Chairlift - 4 people",[["Taillay","chair_lift",false,"ujqxGwhdk@v}@rz@"]]],
  ["lift:la-tzoumaz:tournelle:chairlift-2-people","la-tzoumaz","Tournelle","Chairlift - 2 people",[["Tournelle","chair_lift",false,"ognxGo_ak@}]rj@"]]],
  ["lift:verbier:attelas:chairlift-6-people","verbier","Attelas","Chairlift - 6 people",[["Attelas","chair_lift",false,"}hixGmphk@}h@kzA"]]],
  ["lift:verbier:chassoure:cable-car","verbier","Chassoure","Cable car",[["Tortin-Chassoure","gondola",true,"ipmxGwmqk@by@xtC"]]],
  ["lift:verbier:chaux-2:chairlift-6-people","verbier","Chaux 2","Chairlift - 6 people",[["Chaux 2","chair_lift",false,"iagxGm}jk@{z@iA"]]],
  ["lift:verbier:chaux-express:telemixte","verbier","Chaux-Express","Télémixte",[["Chaux-Express","mixed_lift",true,"_eixGixgk@zQcu@|B}J"],["Chaux Express","mixed_lift",true,"wcgxG_ojk@ug@fQ"]]],
  ["lift:verbier:esserts:ski-lift","verbier","Esserts","Ski lift",[["Esserts","platter",false,"_ykxGasck@uNcU"]]],
  ["lift:verbier:funispace:funispace","verbier","Funispace","Funispace",[["Funispace","cable_car",true,"oeixGsugk@ir@ezA"]]],
  ["lift:verbier:lac-des-vaux-1:chairlift-4-people","verbier","Lac des Vaux 1","Chairlift - 4 people",[["Lac des Vaux 1","chair_lift",false,"kvkxG}xjk@p]lA"]]],
  ["lift:verbier:lac-des-vaux-2:chairlift-6-people","verbier","Lac des Vaux 2","Chairlift - 6 people",[["Lac des Vaux 2","chair_lift",false,"exkxGyzjk@bIsv@"]]],
  ["lift:verbier:le-chable-verbier:cable-car","verbier","Le Châble-Verbier","Cable car",[["Châble - Verbier","gondola",true,"wvfxG}b`k@o|A_tB"]]],
  ["lift:verbier:mayentzet:chairlift-6-people","verbier","Mayentzet","Chairlift - 6 people",[["Mayentzet","chair_lift",false,"_ojxG{hek@xe@i~A"]]],
  ["lift:verbier:medran-2:cable-car","verbier","Médran 2","Cable car",[["Médran 2","gondola",true,"ctixG}xck@bNuwB"]]],
  ["lift:verbier:mont-gele:aerial-cableway","verbier","Mont-Gelé","Aerial cableway",[["Mont-Gelé","cable_car",true,"evjxGytjk@`Oi}@"]]],
  ["lift:verbier:moulins:ski-lift","verbier","Moulins","Ski lift",[["Moulins","platter",false,"utjxGyebk@cEaCqHoF"]]],
  ["lift:verbier:rouge:ski-lift","verbier","Rouge","Ski lift",[["Rouge","platter",false,"yakxG}ock@w@_FyBks@"]]],
  ["lift:verbier:tapis-esserts:magic-carpet","verbier","Tapis Esserts","Magic Carpet",[[null,"magic_carpet",false,"kzkxGurck@cDoF"]]],
  ["lift:verbier:tapis-rouge:magic-carpet","verbier","Tapis Rouge","Magic Carpet",[[null,"magic_carpet",false,"__kxGihck@}@gE"]]],
];

const CONNECTOR_ONLY = 1;
type Way = readonly [id: number, mapName: string, line: string, flags?: number];
type PistePin = readonly [id: string, area: string, name: string, category: string, ways: readonly Way[], options?: {
  /** Marked but ungroomed: listed as yellow by the operator and kept off-piste by the map. */
  itinerary?: true;
  components?: readonly (readonly number[])[];
  /** Pieces with the same map name that belong to a different row, or to none. */
  others?: readonly number[];
  peers?: readonly string[];
  toleranceM?: number;
}];
const pistes: readonly PistePin[] = [
  ["piste:4-vallees:bambino:blue","4-vallees","Bambino","Blue",[[40370388,"Bambino","gozxGoy}k@JABu@}@q@GS_AgHA}AN}AXmAx@iBd@_BB{B"],[74118461,"Bambino","alzxGi_~k@uBhA]D"]]],
  ["piste:4-vallees:cheminee:red","4-vallees","Cheminée","Red",[[68710480,"Cheminée","_txxGob~k@aCt@}Cf@gDx@cFt@qBf@gCIwAD_ABwC^yCr@yDdBsD`A_AH_@f@"]]],
  ["piste:4-vallees:combatseline:red","4-vallees","Combatseline","Red",[[24448708,"Combatseline","{vrxGshwk@Mo@ILCZFZfAbAZG\\i@XQh@En@Np@DVXXLn@@|@Tr@OTRD`@o@dEo@hKR`LAjE^xAbAv@|B@Tr@{AzHLlAwC`M]nDFfB^~An@|ApAnBrB~AbFbD"]]],
  ["piste:4-vallees:etherolla:black","4-vallees","Ethérolla","Black",[[31727569,"L'Etherolla","m~wxG{`~k@Yy@eCsEmBcCaAs@k@M_Ac@gFqHcAaAkAyAqB{AUY_AiB_BeEeAiE{@{Fo@_CcB}Ec@yCAs@Dg@A{@}AeDe@u@_@cA?yC_@aAkA{A"]]],
  ["piste:4-vallees:fontaines-prarion:black","4-vallees","Fontaines - Prarion","Black",[[683587711,"Plan du Fou - Fontaines","mvrxGctok@?xAKf@QAYIc@k@wDcDk@Ic@To@YwA]k@FC\\zAz@\\fALtAq@dDkApHi@|FcBxA_BjDYrHuAdJk@pCmB|CeDrBsF|DsAjEqA|CaAl@iDbDMjA"],[761801229,"Plan du Fou - Fontaines","}wrxGutok@iAPeAS"],[761801234,"Plan du Fou - Fontaines","whtxGg~lk@]lBcChF"],[912543979,"Plan du Fou - Fontaines","mvrxGctok@Id@MLQ@k@}@"]],{"others":[765822402],"peers":["piste:4-vallees:plan-du-fou-fontaines:black"]}],
  ["piste:4-vallees:gentianes-teleski:red","4-vallees","Gentianes téléski","Red",[[135754699,"Gentianes","u}gxGmaqk@kIuCgHsD{@vE"]]],
  ["piste:4-vallees:gentianes-tortin:yellow","4-vallees","Gentianes-Tortin","Yellow",[[31154045,"Gentianes-Tortin","u}ixGeyqk@iD_BeB{C_Bi@{ALy@KoBqBm@M}I^iFx@yM~CgArAY|@k@tC"],[257012966,"Gentianes-Tortin","iqhxGwkqk@cNoFmNcCiFJyAGuB}@"],[257012968,"Gentianes - Tortin","ixkxGguqk@cBxCeExCeHlDaBg@yEj@gJwBcAtBUDEKH_@[iBe@yAg@g@gFm@{@D"]],{"itinerary":true,"others":[316835946,446319375]}],
  ["piste:4-vallees:greppon-blanc-piste-de-teleskis-partie-inferieure-iii:red","4-vallees","Greppon Blanc piste de téléskis, partie inférieure (III)","Red",[[31154000,"Greppon Blanc 1&2 inf.","mtsxGqf{k@_@Do@h@q@v@Wf@m@f@_@j@a@Rw@p@{@VYOiAv@UCo@_@LpBGhAa@tA?pB]xAmBhBkAd@}AqCsAoAqFzAaDpB_BnC"],[31154017,"Greppon Blanc 1&2 inf.","ccuxGsezk@RPRnAaC`GiBtDg@pBOpCMf@HnAGlBIl@_AxC[rA{@xACf@Nf@rAfBb@Z|@V~AMn@U|@@`AU`@A|EnAf@B`CQbBHxDdA`BlA`Bp@hBvAl@r@JFhATNCj@cAVMLHvA`Ej@p@RLzAEf@i@VKPDPl@PlCFPF?KSAo@"]]],
  ["piste:4-vallees:greppon-blanc-piste-des-teleskis-partie-superieure-i-et-ii:black","4-vallees","Greppon Blanc, piste des téléskis, partie supérieure (I et II)","Black",[[29272083,"Greppon Blanc 1&2 sup.","qrsxGaryk@rA~@n@DXPTj@XpAZz@lAfAl@x@XNbAHVJZb@\\r@VV|Bh@bA`ATJf@DJP?Xy@|Bo@t@u@zD?r@lAxGLRfAb@V\\Bv@p@~Cl@fATr@r@dAThBD|BCl@Un@]\\WPWDs@C[B"],[39525794,"Greppon Blanc 1&2 sup.","mtsxGqf{k@l@Y~AbEHrB?fF{Ahc@"],[49840091,"Greppon Blanc 1&2 sup.","iwrxGcjwk@{@@OOYgAMUOIa@?[My@{@SGSDg@b@oBRgA^aAC[McAw@q@cAUi@Mg@EiBFaBAc@DUUeC"],[144003893,"Greppon Blanc 1&2 sup.","gtsxGaryk@WHo@OWF]rAeBnEEz@\\hAB|@uChOKbBPtG"],[911838593,"Greppon Blanc 1&2 sup.","_usxGwqyk@NrGCrIN~Ij@jIO|Ac@tAm@n@Mh@"]],{"components":[[29272083,39525794,49840091],[144003893,911838593]]}],
  ["piste:4-vallees:greppon-blanc-piste-du-telesiege-iii:black","4-vallees","Greppon Blanc, piste du télésiège (III)","Black",[[31154001,"Greppon Blanc 3","aktxG{i{k@NFg@rBuCdI}B|JiBv@mAX"]]],
  ["piste:4-vallees:jean-pierre-rouge:red","4-vallees","Jean-Pierre-rouge","Red",[[31721392,"Jean-Pierre","u|vxGytlk@k@hCa@xC]lAMpA`AtC\\xBq@tC@rBn@|BA`@eAHa@`AmGyDwAOq@VWvB{AbBw@Nq@WkCcDiBiFmAaCoDaDqD}MeA_CkBkCcJyBqCqCa@uCOgB"]],{"others":[912543986]}],
  ["piste:4-vallees:joc:blue","4-vallees","JOC","Blue",[[31153958,"La Joc","kozxGy`_l@QyFCsTXgLLQv@_@zAiAbBe@tCmARSJ[?]aAy@qAgBoDeI{AsBo@Wc@J"]]],
  ["piste:4-vallees:l-alpage:blue","4-vallees","L'Alpage","Blue",[[912543972,"Alpage","m~vxGcsmk@`@oAUaByBaCi@sBuDiEqE_IoEsJgGwP_A[_@Da@v@[fBg@jA}@j@?XHP"]],{"others":[147632057]}],
  ["piste:4-vallees:l-eteygeon:yellow","4-vallees","L'Eteygeon","Yellow",[[1392884224,"L'Eteygeon","y|pxGmgal@q@[Ya@",1],[1392884226,"L'Eteygeon","ojqxGkv`l@F]b@Up@InAeCjCaCTe@RqATy@\\AHURQ"],[1392884238,"L'Eteygeon","saqxGgl`l@gBeBsAcC_AgAOOOA"],[1392884239,"L'Eteygeon","gcqxGef`l@r@aE"],[1392884241,"L'Eteygeon","gkqxG}f`l@|BUrAr@l@E"],[1392884242,"L'Eteygeon","_ssxGkg{k@CsCbAS~AiBxE}TzKoXnEsFtDuIvE{YhC}G`BmDzBmDx@iBb@}Cf@}BdBiDjCcGp@kAb@eB^uBl@uB"],[1396775979,"L'Eteygeon","ewpxGqtal@l@t@p@PXTHECUg@k@sAqDg@e@aAW"],[1396775981,"L'Eteygeon","kzpxGk{al@t@]p@A"],[1396775983,"L'Eteygeon","cwpxGk|al@PqEPkB"],[1396775984,"L'Eteygeon","etpxG_ibl@jARzBvBj@VXC"],[1396775985,"L'Eteygeon","wkpxG_dbl@?o@Gg@o@k@",1],[1396775988,"L'Eteygeon","_vpxGifbl@Ss@^Cl@]"],[1489155841,"L'Eteygeon","euqxGcq_l@bAb@n@DNJzA_@n@m@x@MlAy@bCBdBSf@_@f@IHKAKOEcARiAImASq@a@sAKo@SQe@CoBOSiB@qEyAAK@KFCx@Jl@QxAm@|AwA~@K"],[1489155842,"L'Eteygeon","gcqxGef`l@fBq@hAQjCI@OMIs@FiDmAa@U"],[1489155843,"L'Eteygeon","ojqxGkv`l@_AHa@Y_ANy@@CQHKt@S`Aw@|@qBf@i@lAo@r@MZOtAaAxAPn@d@p@OVRd@rAHDJI[oAO}BOs@YW"],[1489155844,"L'Eteygeon","e_qxGkial@MQw@]cAM_Aj@k@BqA`AI@CUr@o@lBmCv@a@nAuAh@Ap@q@t@Mj@a@t@M^JVT"],[1489155845,"L'Eteygeon","kzpxGk{al@y@Cu@RgDJgBx@i@Jq@n@OQ`AyBdB}CxAu@jA}AlG_CtAG"],[1396775977,"L'Eteygeon","e_qxGkial@V?X[f@UnAIRWNa@d@eFJI"]],{"itinerary":true}],
  ["piste:4-vallees:la-dent:blue","4-vallees","La Dent","Blue",[[263316707,"La Dent","wlvxGgpnk@\\If@NPRNx@HxCG^YVoBUyBX"],[912543960,"La Dent","qqvxG}fnk@Y\\sArFgAl@mA\\aFmCmA@"],[912543984,"La Dent","_uvxGk~mk@a@fB_@vCD~BfAxG"]]],
  ["piste:4-vallees:la-jean-pierre:blue","4-vallees","La Jean-Pierre","Blue",[[912543986,"Jean-Pierre","stvxGqimk@oDtNqA`Dw@^"]],{"others":[31721392]}],
  ["piste:4-vallees:la-meina:red","4-vallees","La Meina","Red",[[49838211,"La Meina","mkuxGmkyk@m@pAo@nC[z@{@xAsA~CkB`FU`AMbAy@KUHmArA[LWOk@}BMaBgAsAq@wAOOU?YJ_BdB[`AWnABn@Xl@"]]],
  ["piste:4-vallees:la-nationale:red","4-vallees","La Nationale","Red",[[263316709,"La Nationale","otvxGupnk@u@v@{@LS^WjB"],[912543957,"La Nationale","wlvxGgpnk@WDgCg@]He@CSL"],[912543964,"La Nationale","myvxGcjnk@Y?wA}AkA{Dy@uHkGeHgBlFgBTuDoEwB}B{AaA"],[912543973,"La Nationale","apwxGu}nk@{Dj@"],[912543975,"La Nationale","axvxGonnk@Yo@w@_@OFKn@GjAWJ"]]],
  ["piste:4-vallees:la-petite-combe:yellow","4-vallees","La petite Combe","Yellow",[[1155973773,"Petite Combe","ibyxG_b~k@_CqAoCmFmAwE_@mC"]],{"itinerary":true}],
  ["piste:4-vallees:les-chottes:red","4-vallees","Les Chottes","Red",[[29288955,"Les Chottes","grvxG_|zk@WPyA`@\\l@rDbDd@lA^pA?fBm@bDaAlG]fDi@zAGh@LfH^pCj@tAOt@_@ZSn@aB|CC\\Db@b@v@~AhBjAf@z@T`Ax@"],[31153993,"Les Chottes","{cuxGijzk@eBgBiDa@gAk@aBqBq@UqB[mB?e@q@uARa@Ga@o@k@a@aAb@aE|@SEo@a@eBUqAe@sAMq@_@"],[49837485,"Les Chottes","onvxGmfzk@u@pDmAbCwHtCuB^Wj@FjA"],[49837487,"Les Chottes","{cuxGijzk@aAiAyDXwA@{BAwH]aBBu@FeDnAmGlB"],[49837796,"Les Chottes","mztxGcmzk@iDLeE@"]]],
  ["piste:4-vallees:les-cretes:black","4-vallees","Les Crêtes","Black",[[544535245,"Les Crêtes","awxxGga~k@[gAkBG_BNcCf@eEbBg@FyAGm@W_A?cBXmCUmAUg@?"]]],
  ["piste:4-vallees:les-drus:blue","4-vallees","Les Drus","Blue",[[49908389,"Les Drus","{rzxGij}k@Tf@pD|D|EbG`@t@"],[544535248,"Les Drus","krzxGwr}k@OlG"]],{"others":[1155973768]}],
  ["piste:4-vallees:les-masses:red","4-vallees","Les Masses","Red",[[164815006,"Les Masses","yuyxGqfal@Mq@y@{BIi@_AiB}AqAeBaAUWMe@MoBO_AS]WGgAEIKEq@Bk@ZuAHaBU]qAMKQ@KFGpCgAp@i@rBc@DKAKQIaBUk@S_As@K[BQ^i@@Qo@Gi@Y]m@BOf@CTI\\_@rA_@~D_@|@q@GUwAM]OWW[g@q@qBIq@Aw@FK\\L"]],{"others":[1029551865]}],
  ["piste:4-vallees:les-mayens:red","4-vallees","Les Mayens","Red",[[49837007,"Les Mayens","ge}xGopyk@eCvJSRO?k@QyCeB"],[49837019,"Les Mayens","q_|xGkzzk@}@b@y@N_Ad@qDvDu@b@"],[49913451,"Les Mayens","gh{xGwp|k@eALcAZeBp@Yb@Gt@BtD"],[74118405,"Les Mayens","mzzxGgi}k@g@Wa@CgAlAe@jAsA`EmDnMSrBk@`C]p@_@NqAa@]N_@dAUhDKlKOv@[x@sArAe@Ne@v@o@~E]|@_BbBw@~BwAlGy@lA]LoA@gD]uBAeADu@`@a@p@a@|BSd@qBrBm@vA{@zCUl@q@`Ak@nA}@`EwBbAoCxB{BlAi@f@Ql@"],[267831679,"Les Mayens","up{xGke|k@gFbGkBtCMf@BhBv@hE^dE"]]],
  ["piste:4-vallees:mont-fort:black","4-vallees","Mont-Fort","Black",[[23154700,"Mont-Fort","u_gxGaksk@A`AmEpGcLxI_BtCqKxXcCtDmC|A{DvA"],[911728620,"Mont-Fort","{vfxGc`tk@oApCmCnEi@jCQrD"],[913302980,"Mont-Fort","}yfxGuetk@VrDEnC"],[1488507300,"Mont-Fort","c}fxGkitk@V`@v@l@Td@^d@f@`AXhA"]]],
  ["piste:4-vallees:muraz:red","4-vallees","Muraz","Red",[[544535244,"Muraz","yryxG}d~k@d@[^uAn@uFVgDt@_QEmIKqDXuFYaE?{COmAa@w@[qAYoBGkA"],[1029551863,"Muraz","}nyxGon`l@s@c@[F",1]]],
  ["piste:4-vallees:novelly:red","4-vallees","Novelly","Red",[[334203363,"Novelly","{crxGwkuk@h@t@t@dDr@fNk@bL"]]],
  ["piste:4-vallees:petit-vallon:blue","4-vallees","Petit Vallon","Blue",[[1029551864,"Petit Vallon","g`zxGkx`l@aAPo@B"],[1155973769,"Petit Vallon","k`zxGox`l@Dw@gBuBsCgFa@g@k@OsAkAs@X"]]],
  ["piste:4-vallees:piste-de-l-ours:red","4-vallees","Piste de l'Ours","Red",[[74118451,"Piste de l'Ours","krzxGwr}k@m@]k@w@e@c@sAG}Ds@{AGaBBcAJ}Dv@uAKeGyCkA{@uBo@u@Cw@f@k@tCI`AQb@[Ho@SiA{@eC}Ck@Ow@?{@^y@tAoBhHq@z@wBKiCk@{@VmAl@wAvAiA`Bo@\\q@TuEd@}BKqCZZT"]]],
  ["piste:4-vallees:plan-du-fou-fontaines:black","4-vallees","Plan du Fou – Fontaines","Black",[[683587711,"Plan du Fou - Fontaines","mvrxGctok@?xAKf@QAYIc@k@wDcDk@Ic@To@YwA]k@FC\\zAz@\\fALtAq@dDkApHi@|FcBxA_BjDYrHuAdJk@pCmB|CeDrBsF|DsAjEqA|CaAl@iDbDMjA"],[761801229,"Plan du Fou - Fontaines","}wrxGutok@iAPeAS"],[761801234,"Plan du Fou - Fontaines","whtxGg~lk@]lBcChF"],[912543979,"Plan du Fou - Fontaines","mvrxGctok@Id@MLQ@k@}@"]],{"others":[765822402],"peers":["piste:4-vallees:fontaines-prarion:black"]}],
  ["piste:4-vallees:plan-du-fou-les-fontaines:yellow","4-vallees","Plan du Fou - Les Fontaines","Yellow",[[765822402,"Plan du Fou - Fontaines","yvrxGapok@_AhCuB~A}C|GiB`CqBbA"]],{"itinerary":true,"others":[683587711,761801229,761801234,912543979]}],
  ["piste:4-vallees:plan-du-fou-siviez:red","4-vallees","Plan du Fou - Siviez","Red",[[40370384,"Plan du Fou - Siviez","{srxGgrok@p@d@l@[pDqFHoASaAdAgCdBeAr@o@Va@KmB_@cBk@}A_AeBy@qBGmCPkBjA}BdBmAhAa@vG_BpBsBlBcAd@_AUkFBgAZU`AFnAeBnGaFrBmDvBsBx@]hBQ~Cu@"],[49965184,"Plan du Fou - Siviez","u{oxG_zrk@eCeIa@e@"],[765822401,"Plan du Fou - Siviez","}vpxGkprk@bCmTNwDcAaE"],[912693093,"Plan du Fou - Siviez","mrpxG{qrk@jCJhBXbCGf@I\\Qh@k@t@c@xAYdAe@PWFa@@g@CS"]]],
  ["piste:4-vallees:theytaz-2:red","4-vallees","Theytaz 2","Red",[[544535241,"Theytaz 2","{uyxG_f~k@JMLs@AiC[iFgA_DsAgQw@}PA{GNyAt@mAEiDMYc@a@"],[544535242,"Theytaz 2","m~yxGqf~k@r@wCtAyBf@}AZoBGcB"]]],
  ["piste:4-vallees:tortin-siviez:blue","4-vallees","Tortin-Siviez","Blue",[[23153690,"Tortin - Siviez","senxGeark@TI?Kq@WgAdAgJsAoAeAwGcNsBiB}GmCsEsAcKcEkAO{FcBiHwEaDcDoBsAqFJeDqAeEb@{F_B"]]],
  ["piste:4-vallees:trabanta:blue","4-vallees","Trabanta","Blue",[[31728088,"Trabanta","wnzxGy}~k@XcDLSXI`BK|@y@lAe@bAUxAaABk@VkAPyD"],[49838649,"Trabanta","otyxGocal@[y@"],[49908461,"Trabanta","c_zxG}d`l@d@cAv@o@xDwFtBcAXa@r@{C"],[49914607,"Trabanta","axyxG_lal@[w@uBcBo@S]@y@d@a@Ha@AwDuAuCy@c@Iq@DOi@KACD@T"],[49914652,"Trabanta","}`zxGqr`l@LwBL_@r@aAlDgBzBg@b@WTYDSMs@]y@QBKL"],[164815003,"Trabanta","kuyxGieal@Mg@",1],[544530679,"Trabanta","wdzxG_q~k@IyBB_@\\_A|@{Af@wAVgBGiH"],[544535243,"Trabanta","y|yxGik~k@i@}B[gDg@cDQyB"],[544535247,"Trabanta","a{yxGea~k@o@c@Yc@a@cBa@eAuEqEO]UkAQW}AUiAkAk@wAEsCS_BNs@n@eB`AuA`C_BbBaBf@s@pA}@l@s@EqAA{AJsDIuCCgFM}@EoAq@oD"]],{"components":[[31728088,544535247,544530679,544535243,49908461,49914652,49838649,164815003],[49914607]]}],
  ["piste:4-vallees:tracouet-prarion:red","4-vallees","Tracouet - Prarion","Red",[[70451907,"Tracouet - Prarion","gduxG_blk@|@yE\\UVF^TT?Z]nAoCb@g@|@W"],[149737724,"Tracouet - Prarion","i{vxGaomk@Bv@bDnA|DjDpCdBrAbBh@|COtHNv@b@X"],[912543977,"Tracouet - Prarion","oxtxG_plk@n@GzA{@nAa@"],[912543978,"Tracouet - Prarion","sqtxGeslk@`@cAvAx@Gd@"],[912543980,"Tracouet - Prarion","{{uxGkolk@~@@dAzB|DbGnB|AxBhAhCu@z@gA"],[912543982,"Tracouet - Prarion","ofvxG}mlk@fE@jCo@"]]],
  ["piste:4-vallees:tsa:red","4-vallees","Tsa","Red",[[49837375,"Tsa","yuvxGkzzk@eAyDK}@IcBQsAe@gAmB_DoD_Je@eB"],[49837398,"Tsa","awxxGga~k@CVLt@nD@|@J~A~AvD|Cb@N`@Ax@[f@Rd@bDTjERjAb@j@fIjIpAbAlAvAp@dAtAdAhAh@tB`DTr@PhADhBUvB{@lF[vAQ\\]`@"]],{"others":[49837235]}],
  ["piste:4-vallees:variante-pracondu:blue","4-vallees","Variante Pracondu","Blue",[[31721391,"Variante Pracondu","u~xxGqjmk@y@AeBmBoBgFeDaFqEiF{AeFwAaI"],[231704350,"Variante Pracondu","e|xxGi`ok@LvCXpA\\pCJnBI`Ao@tAGh@@f@Jt@Ax@"],[270064634,"Variante Pracondu","}{xxGmxmk@JxA?jAGp@YbBaA~B"],[912543993,"Variante Pracondu","i{xxGcfnk@[pBIbA?~BFnAHn@"],[912693094,"Variante Pracondu","g|xxGqaok@@f@",1]]],
  ["piste:bruson:grand-tsai:red","bruson","Grand-Tsai","Red",[[28234450,"Grand Tsaï","egaxGa_zj@JTjEo@nDEjDRhChAlApAp@bA`AdD`@B@S"],[28234451,"Grand tsai","y{_xG}}zj@NS^f@Pb@Nt@MzAhCfGiDrCg@dAeCdBuB~CeBpEsApEOB"],[51783733,"Grand Tsaï","y{_xG}}zj@C]GMY?c@NyAlAcCdD{@XyFZsCbAsAzBwA`@_CpBuCzC"],[913320064,"Grand Tsaï","wn`xGouzj@OjK_A~J"]]],
  ["piste:bruson:la-cot-bruson:yellow","bruson","La Côt-Bruson","Yellow",[[255543781,"Itinéraire Bruson","qqcxGye}j@?QW]Q_AKqCB{DMWcBYi@s@wAmEUQk@E_@RYjAUvCgAdAaATq@o@y@kCe@wEOwFMiA[m@]WK@e@l@UG}A{C{AwDGi@p@{AhC_CnBwINgArA]JONcAPe@NcAJWjBsAt@GjAa@dCoA\\N^C\\_@Nc@MoC"]],{"itinerary":true}],
  ["piste:bruson:la-cot-le-chable:yellow","bruson","La Côt-Le Châble","Yellow",[[255550466,"Itinéraire Le Châble","uqdxG}y~j@eBgCaBy@_BgA_@EoBd@aAZ{@t@QAk@wAw@oAcBsB{@mBUCYJaA`A_@`A[vBq@jBYT[JQGQO[eBQyAMWsAl@[?m@?gBYYOW[o@Do@ZYMQc@Hq@m@qEi@kAm@u@i@[Yg@k@iDQAAG@c@QB{@rAa@{@MCe@r@_A~@CJ"]],{"itinerary":true}],
  ["piste:bruson:les-otanes:yellow","bruson","Les Otanes","Yellow",[[93354319,"les Ottanes","upaxGk~yj@}BFuB}@{AcB[QeOxD_Kz@aA?iAQeD}BeA_@i@_BQmBDSz@kAp@{CEwCDm@FSbB_CtByANSGiDPaBQaEVcIAg@Ms@w@iA_AiC_A_@kAKiAz@o@RQAOKg@aAMi@IqA"]],{"itinerary":true}],
  ["piste:bruson:moay:red","bruson","Moay","Red",[[28234729,"Moay","ikcxGwd|j@vAc@t@c@Nk@f@i@Zs@j@uBTqA"],[31141999,"Moay","uicxGme|j@YmAoAuCk@yCYuK?wAJiBJ]LMf@M|@A^J"],[1101789758,"Moay","ebcxGqq|j@rAqD\\Yv@Y"],[1410957112,"Moay","cubxGo_}j@oAVuAj@Yl@uDn@s@x@eC?y@[EmBXqAHgB_@aAi@Y"]],{"others":[28880869]}],
  ["piste:bruson:monneyeux:blue","bruson","Monneyeux","Blue",[[28880868,"Moneyeu","mdaxGiv|j@i@D{At@wBXs@DeBMwAJWLOPe@nAQNiBdAgAb@q@DOHOVY~@_@b@a@B}@Oi@JeCrBe@Gc@[i@M{@e@mA`@k@B_Ay@y@cBg@s@gBuAi@AKK"],[130309764,"Moneyeu","it`xG}n{j@`@MDIAKoADYPi@dAUTo@Rg@JcAYy@j@sBb@{Bb@eAEe@HW\\m@hAu@^e@~AgAb@}@jAoAlAk@v@ICfAwDdA_DG]c@_@Ga@Dw@Xe@lAs@r@gALIj@ARSB}@\\kBfB}@j@{@D_@ASa@y@I_@BWP_@RWZUbDmAN]H_BLQp@e@Ri@f@[J_@dAuAN[Je@DiAt@_CKw@BSh@g@BSEu@Og@FoAA_@YeBBa@VWESOHWp@CvASxAAh@"],[255543782,"Moneyeu","shcxGea}j@c@BOQMu@@_AXI"],[1055020860,"Moneyeu","ay`xGq}|j@ADQ@m@MMNs@zFWb@UCw@k@o@YUA{@H"],[1410953761,"Moneyeu","uv`xGoi{j@L{@XgAb@i@"],[1410955440,"Moneyeu","mxaxGcwzj@Bi@\\u@"],[1410955442,"Moneyeu","ebcxGqq|j@xB}Bh@S`BZbAdA~AdAdA[xB}CHoD~AaFbB{@~Ae@lCHRs@FeCNeCMDc@~Aw@t@g@Ys@}@u@EsAtAeAGqBBUXU`AgAr@yDlAgBIaD`@_BxAiARu@Y"]],{"components":[[28880868,1055020860,130309764,1410955440,1410953761],[255543782,1410955442]]}],
  ["piste:bruson:pasay:black","bruson","Pasay","Black",[[27416152,"La Pasay-FIS","ogaxGy}yj@WE]QkLuU{@{@uJyWqA{F"],[28234728,"La Pasay","upaxGk~yj@Ms@SwBaD}I]oAMoAGmB"],[28830975,"La Pasay","egaxGa_zj@_@~DS|@c@HWOeBqByAoB"],[255543758,"La Pasay FIS","ufbxGyw{j@aAwK"],[257010023,"La Pasay","whbxGqd|j@y@{ByAyGi@gAkCuDo@iCe@Ea@\\@N"]],{"others":[255543780]}],
  ["piste:bruson:pissevache:red","bruson","Pissevache","Red",[[28234454,"Pissevache","y{_xG}}zj@J{@pBqJ"],[42981923,"Pissevache","m{_xGy_{j@nBg@t@}@R}@GsA_AyBeEsF_Ab@wDdA_AAsC{@"],[256810884,"Pissevache","ez`xGio{j@qE}Bg@_BWg@uCyA]o@GSAYh@aAZUbDmAN]q@gAi@o@k@mA{A{By@aAuAoAa@m@"],[257010030,"Pissevache","eebxGyg|j@o@e@y@oAgAwBsA_A"]],{"components":[[28234454,42981923],[256810884],[257010030]]}],
  ["piste:bruson:sur-le-six:red","bruson","Sur le Six","Red",[[28234455,"Sur le Six","a~_xG_s{j@oD{DeCoDg@C}@d@I\\?b@TbCEPOJO?GJEPGrB_CMw@Jc@VsBEYFw@j@UD"]]],
  ["piste:la-tzoumaz:coeur-inferieur:red","la-tzoumaz","Cœur inférieur","Red",[[40891592,"Cœur inférieur","qmpxG{qbk@{GyKiBaAkDkA{G{Is@e@"],[37606347,"Cœur inférieur","siqxGeock@gAGg@BwA`@oChDeBdGiAvAy@zCg@~@mB\\"]]],
  ["piste:la-tzoumaz:coeur-superieur:red","la-tzoumaz","Cœur supérieur","Red",[[213213219,"Cœur supérieur","qmpxG{qbk@yEx@iAp@a@z@CZJb@x@nBzDbFFp@Up@cAxAuA~@qApB_BJmDo@o@k@"],[910556930,"Cœur supérieur","aooxGskak@c@eAiBoCgBuAsBuEw@cEgKcNmAYwAC"]]],
  ["piste:la-tzoumaz:combe-du-nord:red","la-tzoumaz","Combe du Nord","Red",[[23154708,"Combe du Nord","qhoxGgz`k@Gj@d@~IB|CIzCQhA]XqBgC{GaKsA}DyDwDgJiKsF}G{BeAuAC"],[213215500,"Combe du Nord","igoxG_t_k@LyGmAcC"]]],
  ["piste:la-tzoumaz:croix-de-coeur-planards:blue","la-tzoumaz","Croix de coeur - Planards","Blue",[[910556929,"Croix de coeur - Planards","}coxGiqck@TDfAjAf@dAR|@z@`IRv@`AbBXbAzA|CzAvB~A~CVXZBtCIn@FxAdAdBd@`@nAhBnHxCzC^h@Px@?|@JFHSCcCqBaGa@wEBgCGs@k@oEi@cCq@qHs@eFIsCRkEKaF"]]],
  ["piste:la-tzoumaz:planards-carrefour:blue","la-tzoumaz","Planards-Carrefour","Blue",[[30077405,"Planards-Carrefour","qbnxGixck@LkBXy@x@yAp@w@XMbACdAg@"]]],
  ["piste:la-tzoumaz:planards-esserts:red","la-tzoumaz","Planards-Esserts","Red",[[303590047,"Les Esserts","ebnxGgzck@p@_@jIiAjBg@fBgBl@_AbA[hEHnB]zAi@t@k@h@CxAPjLzBfAQ`@c@vCH"]],{"others":[28283143]}],
  ["piste:la-tzoumaz:saxon:red","la-tzoumaz","Saxon","Red",[[28770272,"Saxon","mfoxG{s_k@ODiB}A{JqRgFaA}LmMiF{@kFaDwBeBw@gCaA}L"],[910556926,"Saxon","ijoxGcb`k@{Bm@}FsE"]],{"toleranceM":20}],
  ["piste:verbier:attelas:red","verbier","Attelas","Red",[[40892547,"Attelas","cujxGspkk@CeAFw@x@g@bEpAh@fCzBvFjA~A`GrKbOnB~K`GvAhBlA`E|@zEc@`PmClF@nB"],[911831628,"Attelas","weixG{shk@eC_@"],[911831640,"Attelas","u~hxGy_ik@PvFErASr@kAxB[z@a@tCI@"],[911831641,"Attelas","etjxGmakk@~@}A`AeC"],[911831644,"Attelas","wvjxG}`kk@pAOdBDvB{BvBU~AL"],[911831646,"Attelas","ofjxGkekk@R~@Av@O^o@t@Ub@QdAYhC"],[912694616,"Attelas","_jjxGiwjk@lAb@bIm@"],[912695019,"Attelas","cpjxGqhkk@x@mCf@mAPEVR"],[1359813772,"Attelas","qcixGkihk@UHISJiBEyBYwAQI"]]],
  ["piste:verbier:bleue-a-fernand:blue","verbier","Bleue à Fernand","Blue",[[911735420,"Bleue à Fernand","cmhxGs{ik@`@x@fAv@FN?LGDmDd@rArAlBt@vEzA^Bd@K^Fz@`AFVVnA\\dAH~ATdAfDGPc@@qA`CaLTq@`@m@jCaFPk@D_ACaCF_B|@kEZu@dAk@L[`@wD`A{A"]]],
  ["piste:verbier:chassoure-tortin:yellow","verbier","Chassoure-Tortin","Yellow",[[30120878,"Chassoure-Tortin","_nkxGqslk@UOy@mAcB_D"],[30121048,"Chassoure - Tortin","gjnxGwjqk@_Bo@}C}B{CgDaFaIiEwIqDwF}AyAwBcEw@yB"],[158850886,"Chassoure-Tortin","ctlxG{|nk@s@v@Q`@W|B_@pAMR_@@wAgAeCsC}BuDy@}B_@cBa@cAK{ASaAoAeDu@_CWoA_@_AeA}DGcAGQK@EJM`DKz@KAByAOkFPkC^}A\\w@r@eAnAkAbAm@@Uw@uCYSmBg@mCi@}ImDi@OyE}Cq@o@"],[158850887,"Chassoure-Tortin","gjnxGwjqk@AMJGhDPbAPxAt@nA\\zC\\zCGBGNArC?x@K"],[180399396,"Chassoure-Tortin","wolxGytnk@Ga@cAkBi@gBGIMA"],[215634360,"Chassoure-Tortin","klmxGugqk@a@qCs@uB"],[249991477,"Châssoure - Tortin","c~nxGo_rk@k@}CGi@?UFKpDZfAV|@l@JBBQ"],[683587714,"Chassoure-Tortin","}|kxGulmk@cD{F}AoBeC}IiDiLg@oC"],[1391597414,"Chassoure-Tortin","yskxGe}lk@u@uAkAyCaD_G"],[1396458984,"Chassoure-Tortin","sskxGo{lk@Eu@"],[911298245,"Chassoure-Tortin","}skxGuvlk@CWYEf@{B"]],{"itinerary":true}],
  ["piste:verbier:chaux:blue","verbier","Chaux","Blue",[[23214318,"La Chaux","q~hxG}_kk@CCJaAnAaAfDuB^c@dA_@nCPrAt@h@`@x@dCnJDzF]"],[911735423,"La Chaux","_qgxGw|jk@zBbBhHB"],[1053564350,"La Chaux","wugxGgckk@TJJTPv@bBtB"]]],
  ["piste:verbier:clambin:yellow","verbier","Clambin","Yellow",[[30121810,"Clambin","qzhxGgpek@YLSVr@nAv@`Er@tBfAg@nD|D|@p@k@`BnAr@rAc@zHvBy@nC{BzD}@`A{CbA"],[114439028,"Clambin","klhxGifdk@kATiAGu@]qA{@mAmAiFsCsBk@mAk@qAQKB?F"]]],
  ["piste:verbier:col-des-mines:yellow","verbier","Col des Mines","Yellow",[[53588953,"Col des Mines","}ulxG{ihk@jAn@dBb@r[po@"]],{"itinerary":true}],
  ["piste:verbier:combe:red","verbier","Combe","Red",[[23153702,"Combe","qqixGqsgk@s@zF}PnZeBhE^rGCfAoAvEoDpJ"],[314117009,"Combe","sjixGmagk@qE_BeGfA"],[911831636,"Combe","mojxGulek@m@n@"]]],
  ["piste:verbier:esserts:blue","verbier","Esserts","Blue",[[28283143,"Les Esserts","gglxGcgdk@NWLAdIhLz@tAZ`APhAEN"]],{"others":[303590047]}],
  ["piste:verbier:fis-inferieure:black","verbier","FIS - inférieure","Black",[[256281779,"FIS","m}ixGswjk@lI~IlE`EfBh@fDl@tC~AfDvGRj@sBnBsB`BMt@BhAb@lBd@jDgCnE}E|FsEpGg@pAqBxBWj@Bp@RbBLvCJb@`ApAT`@FxAsIxJoHvQcCzB"],[1359845983,"FIS","yijxGcqfk@UFk@nBsD`HmBxC]r@cAvF{DvDc@JO`@"]],{"peers":["piste:verbier:fis-intermediaire:black","piste:verbier:fis-superieure:black"]}],
  ["piste:verbier:fis-intermediaire:black","verbier","FIS - intermédiaire","Black",[[256281779,"FIS","m}ixGswjk@lI~IlE`EfBh@fDl@tC~AfDvGRj@sBnBsB`BMt@BhAb@lBd@jDgCnE}E|FsEpGg@pAqBxBWj@Bp@RbBLvCJb@`ApAT`@FxAsIxJoHvQcCzB"],[1359845983,"FIS","yijxGcqfk@UFk@nBsD`HmBxC]r@cAvF{DvDc@JO`@"]],{"peers":["piste:verbier:fis-inferieure:black","piste:verbier:fis-superieure:black"]}],
  ["piste:verbier:fis-superieure:black","verbier","FIS - supérieure","Black",[[256281779,"FIS","m}ixGswjk@lI~IlE`EfBh@fDl@tC~AfDvGRj@sBnBsB`BMt@BhAb@lBd@jDgCnE}E|FsEpGg@pAqBxBWj@Bp@RbBLvCJb@`ApAT`@FxAsIxJoHvQcCzB"],[1359845983,"FIS","yijxGcqfk@UFk@nBsD`HmBxC]r@cAvF{DvDc@JO`@"]],{"peers":["piste:verbier:fis-inferieure:black","piste:verbier:fis-intermediaire:black"]}],
  ["piste:verbier:fontanet:red","verbier","Fontanet","Red",[[30121241,"Fontanet","mahxGmnik@d@r@Rl@@r@In@Un@{BbEIxBTtI@|D"],[239184143,"Fontanet","oihxGu{gk@JnAIt@s@rBa@zA]x@e@fEg@lBgA`C"],[354023428,"Fontanet","_dhxGelhk@o@z@{@lCiArFE`@DZ"],[444857249,"Fontanet","wqhxGmagk@Wj@q@H",1]]],
  ["piste:verbier:grand-creux:blue","verbier","Grand Creux","Blue",[[1136826661,"Grands Creux","i~hxGcbkk@L}Bf@oCtDiFlDeAlM_FhC{A|@F"]]],
  ["piste:verbier:hattey:red","verbier","Hattey","Red",[[28198917,"Hattey","q}hxGuqek@_B]u@@_Cc@{AV{@i@g@Ki@YOU"],[28427264,"Hattey","qzhxGgpek@}@_@",1],[28767894,"Hattey","w|hxGgcgk@Z`CGbDf@bGP~ElBtO\\dG"],[30122144,"Hattey","}uhxGarek@eApAs@DY]"],[444857248,"Hattey","o|hxGgqek@a@M",1]]],
  ["piste:verbier:lacs:blue","verbier","Lacs","Blue",[[23153669,"Lac","mkkxGsnkk@OUe@}A[o@i@q@g@UuATi@^CFGnC"],[23214323,"Lac","wvjxGovjk@?mITuBo@iAiDoDeDqB"],[23214324,"Lac","qhkxG{lkk@[I_Am@qA?_AT{@IaBi@KvAcBbLYzC\\NBO"],[256281778,"Lac","axkxGkakk@NhDAt@U@"],[1053563775,"Lac","abkxG_pkk@q@P}CpA"]],{"others":[23153667]}],
  ["piste:verbier:mont-gele-chaux:yellow","verbier","Mont-Gelé-Chaux","Yellow",[[257012967,"Mt-Gelé - La Chaux","ejjxGe_mk@fCaNlBeCfC}@bVnCrJ|A~PfI|Hd@"]],{"itinerary":true}],
  ["piste:verbier:mont-gele-tortin-grande-journee:yellow","verbier","Mont-Gelé-Tortin (Grande Journée)","Yellow",[[28235365,"La Grande Journée (Mt-Gelé - Tortin)","{ejxGktlk@Eo@a@qCaBwCcAoA}BZmAiBWkI\\sDLkJGoD|C{b@`@wX}CuKe@kNwAyDsCaJo@i@iB\\"],[911298246,"Grande Journée","s~jxG}oqk@mJlGqDb@u@OaAiEqAwCkAiB"]],{"itinerary":true}],
  ["piste:verbier:moulins:blue","verbier","Moulins","Blue",[[47001958,"Les Moulins","}dkxGypbk@FRtEdDdHbEJUGG"],[314117025,"Les Moulins","sckxG{pbk@?l@",1]]],
  ["piste:verbier:piste-des-profs:black","verbier","Piste des Profs","Black",[[24448833,"Les Profs","sjixGmagk@}IhGsAfBwDdEmAzCBxIOb@eC|Cm@vBk@tAuBbE_CT"]]],
  ["piste:verbier:rouge:blue","verbier","Rouge","Blue",[[23153651,"Le Rouge","o_kxG}nek@m@fDTxIdAh@Lx@n@z@_D`WoAxElA|IINE?CK"],[397808976,"Le Rouge","kgkxGikek@P`@`C^x@M"],[1136752807,"Le Rouge","kdkxGmoek@\\`@nAtC"]]],
  ["piste:verbier:vallon-d-arbi:yellow","verbier","Vallon d'Arbi","Yellow",[[32887631,"Vallon d'Arbi","yrpxGumgk@u@f@{@xA"],[50413394,"Vallon d'Arbi","_`qxGu}fk@a@`C"],[185444936,"Vallon d'Arbi","aaqxGsyfk@i@jBIxB[zB@r@",1],[365353889,"Vallon d'Arbi","axpxGuggk@_@NcAtBm@l@g@bAcAfA"],[472460323,"Vallon d'Arbi","_kqxGk|ek@uBhBQ@k@Ke@_@UIoBd@"],[683589293,"Vallon d'Arbi","ipmxGu`hk@iBj@eBCmCp@uGb@oCcAkE|AgA}@yAs@mAmAgAsIyAo@Mw@aAU_B^"],[910556938,"Vallon d'Arbi","ocqxG}lfk@_@bAiBnCUzBAhBGl@",1],[910556940,"Vallon d'Arbi","_vqxGoyek@YF",1],[911298247,"Vallon d'Arbi","}ulxG{ihk@KP}@Za@EkDyAo@O{BeAe@Fw@U]FmA?KTi@f@CPq@lAMp@S^En@Bl@c@`@If@?Z"],[914821232,"Vallon d'Arbi","oiqxGc}ek@[DSP"],[914821233,"Vallon d'Arbi","yhqxGu}ek@IPK?"],[1361882108,"Vallon d'Arbi","{`oxGoohk@sAf@aBP_Bd@Wd@i@vB]h@c@\\oB~@y@TsCpAmCN_C^Q\\[jAUXgBpAcAb@w@`AyApAiBr@e@\\m@RML"],[1443419404,"Vallon d'Arbi","kvpxGsigk@IX_@^"]],{"itinerary":true}],
];

export const VERBIER_REVIEWED: readonly ListedReviewedEntry[] = [
  ...lifts.map(([id, area, name, category, parts]): ListedReviewedEntry => {
    const [feature, ...rest] = parts.map(([mapName, liftType, download, line]): ReviewedFeature => ({
      kind: 'lift', name: mapName ?? name, liftName: mapName, liftType, download, line: decodeLine(line),
    }));
    return { source: { id, kind: 'lift', area, name, category }, feature, parts: rest };
  }),
  ...pistes.map(([id, area, name, category, ways, options]): ListedReviewedEntry => ({
    source: { id, kind: 'piste', area, name, category },
    peers: options?.peers,
    feature: {
      kind: 'piste', pisteName: ways[0][1], pisteRef: '', guardUnnumbered: true, offPiste: options?.itinerary,
      components: options?.components, outlines: options?.others, toleranceM: options?.toleranceM,
      ways: ways.map(([way, mapName, line, flags = 0]) => ({
        id: way, pisteName: mapName, pisteRef: null, line: decodeLine(line), connectorOnly: (flags & CONNECTOR_ONLY) !== 0,
      })),
    },
  })),
];
