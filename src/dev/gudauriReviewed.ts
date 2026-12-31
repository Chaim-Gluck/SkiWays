import { listedRegistry, type LiftPin, type PistePin } from './listedRegistry.ts';

// Reviewed 2026-12-31 against the operator's list and its own piste map laid over the shipped graph. Rows carry the
// operator's IDs, because several share a name. One mapped piste that the operator lists as two or three (Kobi, Frini,
// Goodaura 2, Kudebi 1) closes only when all of them do, as does the upper Kobi gondola, which it draws and lists twice, and so does Tatra 1, whose line fits both Tatra 1 and 3.
// Static on purpose: never derive this registry from a live report.

const lifts: readonly LiftPin[] = [
  ["lift:19470c89-db0a-4b0a-b45c-ce3194b7c5f9","gudauri","KIKILO","chairlift",[["Kikilo","chair_lift",false,"y_hbG{yrnGmgAoF",1196532543]]],
  ["lift:2c3c5e26-6815-43f0-b01c-567e1953269d","gudauri","SHINO","chairlift",[["Shino","chair_lift",false,"{rfbG{`onG_wBieA",472374253]]],
  ["lift:3258eeea-fc8a-41fd-8bc0-8de3dd9a78a3","gudauri","NEW GOODAURA","chairlift",[["New Goodaura","chair_lift",false,"eefbG{|pnGk_Acb@",1196532544]]],
  ["lift:3395fdf9-7661-4465-a1ec-96ed8bd771c3","gudauri","KUDEBI","chairlift",[["Kudebi","chair_lift",false,"iwibGirqnGem@mgA",663639361]]],
  ["lift:657dbdd5-029b-40c0-8843-8c3cf6f1f864","gudauri","KOBI","gondola",[["Kobi 2","gondola",true,"k~qbGsaqnGf_CvA",665084640]],null,["lift:b2283ea7-9a9b-4a71-a28e-c26f4a701c45"]],
  ["lift:b2283ea7-9a9b-4a71-a28e-c26f4a701c45","gudauri","KOBI","gondola",[["Kobi 2","gondola",true,"k~qbGsaqnGf_CvA",665084640]],null,["lift:657dbdd5-029b-40c0-8843-8c3cf6f1f864"]],
  ["lift:7fdc8090-ee4f-4021-95b1-f681ed0828fc","gudauri","GOODAURA","gondola",[["Goodaura","gondola",true,"ucfbGe{pnG}Oi@sQgA{Sq@_XsAgK_@kJm@sZyA",158744075]]],
  ["lift:a041b49b-7349-4c04-b19e-ce687ca231c7","gudauri","SOLIKO","chairlift",[["Soliko","chair_lift",false,"kcfbGg_pnG}GgDgpAap@cY_O",158744077]]],
  ["lift:afffc1d7-fccd-41b4-8f6c-2e07d7502e98","gudauri","ZUMA","chairlift",[["Zuma","platter",false,"e}ebGkjpnGyNiF",158817616]]],
  ["lift:bf67b076-e656-4706-9132-e6e380666838","gudauri","PIRVELI","chairlift",[["Pirveli","chair_lift",false,"ikdbGcoonGqu@yL",158744059]]],
  ["lift:c31ef952-68f3-42cc-803e-24ea2b7672d0","gudauri","SADZELE","chairlift",[["Sadzele","chair_lift",false,"cckbGqdrnG_lAoZ",158744060]]],
  ["lift:ddc98973-2393-4054-a0c2-856360178ea3","gudauri","FIRNI","gondola",[["Firni","gondola",true,"amjbGqeqnGuoBdF",663643826]]],
  ["lift:f293742b-d412-478a-a796-815402ffbd57","gudauri","SNOW PARK","drag-lift",[["Snow Park","chair_lift",false,"}djbGijqnGw_@_m@",158744055]]],
];

const pistes: readonly PistePin[] = [
  ["piste:02a5247d-60b4-4e18-8354-b2ebc5a46f83","gudauri","Tatra 3","medium",[[472374255,"Tatra 1",null,"kijbGahqnGFPt@d@FpA@dBr@rFfGvTt@tFfAlF|DjJfBlCdBhDlH|K|AhAjEr@dDZzBB`Dy@zE{CpIsErBUrGgBjQqFnAAzARlClAZj@M^QHQU"],[668794711,"Tatra 1",null,"_|fbG{eonGlD`E~@n@d@EPc@Ag@"]],{"peers":["piste:b21ae823-07ab-4514-9950-19d02844644d"]}],
  ["piste:0597bc28-d8ba-42e7-bc2a-edccb25d062e","gudauri","Kudebi 3","difficult",[[158744062,"Kudebi 3","3C","cekbGy{snGLS`@Nd@t@~@r@zA~ArAxBpAlC`AtIh@`D"]]],
  ["piste:0d5c3e30-b4fa-44ba-904e-5f0fa663a1c2","gudauri","Sportuli 1","medium",[[158820480,"Sportuli 1","2C","ofibGerpnG`BnBxBj@XDvBQz@@`AUlBS~@ZdAt@xBhAdCj@p@AxAm@|HwBlBu@tDDrA`@jElC`FlApAh@f@p@ZfAtAdBbBlAfCr@pCB`EUvA@`@o@"]]],
  ["piste:14ad930b-ecff-409a-910c-2dcc37a8012c","gudauri","Kudebi 1","difficult",[[158744065,"Kudebi 1","3E","{jkbGy|snG}@AqB_@sAEy@Ba@KcAg@UYi@sALjA?vALbELnARtA~@jD"],[668794716,"Kudebi 1",null,"avkbGemsnGf@zAn@~@dFpEzBrAbAb@rALdDMvEPpAE"],[1483001622,"Kudebi 1",null,"cekbGy{snG[o@c@KwBZcCx@wBpASd@oAtEEjB"],[1483001621,"Kudebi 1",null,"_ujbGs}rnGRR|HnP~BfDlAzBzEhDlCjCpC~E"]],{"peers":["piste:7672007d-1bb1-474d-9cf5-e0fcc7672f68"]}],
  ["piste:1cc06adf-73f6-48fc-a310-7da8c5160f9c","gudauri","Kobi","medium",[[668794718,"Kobi",null,"m}mbGm_qnGyCCmBXqEcA}Kq@gFcCcDgAaDWeHZ{DAqBIuAWiFsAyJsAqBBqAJwAZeDvBcCfAiJdDkAFqAMqBs@aCC[PK^"],[1259783835,"Kobi",null,"eynbGmbqnG_Aw@yB_E}A}A]cBiEiBYDAb@~@~FM`@"]],{"peers":["piste:cd157632-58b6-4210-bc0e-2aea734bd996","piste:55e9d49c-276e-4355-ac91-810624d5e821"]}],
  ["piste:445a07c5-9960-42cb-9f7e-102e472cbc61","gudauri","Sadzele 1","black",[[1478541348,"Sadzele 1",null,"}wmbGmbsnGyApA]bBv@bI`@nGn@bAxAxAxIhGlBzBlCrBzBp@~G^fBKpEu@fFg@hFChAM|Ao@nDg@xHoE|CsCBe@c@}@}A}EQgC"],[1478541349,"Sadzele 1",null,"ackbGiernGrDp@ZChAc@"]]],
  ["piste:4a03b15d-a92a-48ba-a622-172d7556e20a","gudauri","Sadzele 2","black",[[170360734,"Sadzele 2",null,"cpmbGa`snGHSpBn@ZK\\qCVJfDjCzAxBRLFMOqBDG`@?zAnAlGdDnAvBdADhA[f@EnAa@"],[170360737,"Sadzele 2",null,"{ilbG{urnGbAsCb@cCKc@SSqAq@w@eA}FaPg@u@{A{CMk@Bm@Ry@jA}@"]]],
  ["piste:55e9d49c-276e-4355-ac91-810624d5e821","gudauri","Kobi 3","medium",[[668794718,"Kobi",null,"m}mbGm_qnGyCCmBXqEcA}Kq@gFcCcDgAaDWeHZ{DAqBIuAWiFsAyJsAqBBqAJwAZeDvBcCfAiJdDkAFqAMqBs@aCC[PK^"],[1259783835,"Kobi",null,"eynbGmbqnG_Aw@yB_E}A}A]cBiEiBYDAb@~@~FM`@"]],{"peers":["piste:1cc06adf-73f6-48fc-a310-7da8c5160f9c","piste:cd157632-58b6-4210-bc0e-2aea734bd996"]}],
  ["piste:5ca4fd5d-c9c6-4766-ae10-439a69830e3c","gudauri","Pirveli","easy",[[158744076,"Pirveli","1A","{cfbGs{onGf@AvC`@nCRjCtAhBpAtBjAdC|@rATrBBxAf@pCd@zKlDz@JVE`@g@z@iBDg@CWs@_@"]]],
  ["piste:5f4b57c1-2aae-4bf7-ba08-5ae5cecb775f","gudauri","Kudebi 2","difficult",[[1235084637,"Kudebi 2",null,"_ujbGs}rnGbBSzA[XA^NrPdRrApCHZ@Z"]],{"others":[1483001620]}],
  ["piste:5f6530b9-1f74-489a-838a-05ba39c4860c","gudauri","Sportuli 2","medium",[[1259783833,"Sportuli 2",null,"wigbGwzpnGn@z@z@zAvApAbAlBZ\\d@tAt@fAKnATl@"],[1259783834,"Sportuli 2",null,"s`hbGckpnGl@m@z@_B`BiEz@mAhAiAhEMx@Kz@Cx@H"],[1483001624,"Sportuli 2",null,"urhbGm}pnGlEVnDpCjBfJf@hA"]],{"components":[[1259783833,1259783834],[1483001624]]}],
  ["piste:6852d5ce-10da-4a7e-9da2-a1e220017428","gudauri","Goodaura 2","medium",[[158820418,"Goodaura 2",null,"{ehbGakqnGx@_@p@Iz@C`ALfA\\fLoCtAD~@NdAZlC|BjDbCpA\\rBm@~C_@lABh@TrGvFvAb@b@XBR[d@"],[668794725,"Goodaura 2",null,"}zfbGg{pnG^k@|A}At@Uj@oA\\wAj@{@"],[1259783831,"Goodaura 2",null,"wcgbGcjqnGj@jA|@fC`@t@t@b@ZF~ATxAD"],[1483001623,"Goodaura 2",null,"mjibGcgqnGlZV"]],{"components":[[158820418,1259783831,668794725],[1483001623]],"peers":["piste:bbf868cf-a806-4efa-aab4-15b4015e6c8f"]}],
  ["piste:6971fade-6611-4f87-bb05-480a66424caf","gudauri","Goodaura 1","medium",[[668794714,"Goodaura 1",null,"yhjbGwhqnGTSx@Uh@^bB?nDmC`Ba@|@IvAJ|D~A~HlIpAt@v@ZlEr@bDAbAOb@m@pAoFLYt@c@~EwAdIhB`ClAxBtCjEpAtBhBrDlBT@ZG`E}Bp@Dx@b@zBdCd@Nr@MhFl@dAChBW`@Oj@i@`@y@Dc@MWi@K"]]],
  ["piste:6cfdd513-5605-4ec7-b51b-f7435ec496e5","gudauri","Khada","medium",[[158817289,"Khada","3D","}ojbG{esnGDYLMJBx@lBp@p@~C`ClBp@nA~@^p@vGlJTr@EZ"]]],
  ["piste:74bb612e-2314-4348-a009-bea730ea85cb","gudauri","Kikilo 1","medium",[[158744069,"Kikilo 1",null,"yhjbG{_snGnCj@x@G~@]pAaAtFoCvA{@lMaFpHaDzEyAfCi@lCM"],[1259783840,"Kikilo 1",null,"}khbGyxsnGlBOfB@j@JZl@F|@@zGLlEf@fEz@tCRhC"]]],
  ["piste:7672007d-1bb1-474d-9cf5-e0fcc7672f68","gudauri","Kudebi 1","difficult",[[158744065,"Kudebi 1","3E","{jkbGy|snG}@AqB_@sAEy@Ba@KcAg@UYi@sALjA?vALbELnARtA~@jD"],[668794716,"Kudebi 1",null,"avkbGemsnGf@zAn@~@dFpEzBrAbAb@rALdDMvEPpAE"],[1483001622,"Kudebi 1",null,"cekbGy{snG[o@c@KwBZcCx@wBpASd@oAtEEjB"],[1483001621,"Kudebi 1",null,"_ujbGs}rnGRR|HnP~BfDlAzBzEhDlCjCpC~E"]],{"peers":["piste:14ad930b-ecff-409a-910c-2dcc37a8012c"]}],
  ["piste:7f98ebe1-0ec2-4079-960b-f5bc94d56972","gudauri","Kikilo 2","medium",[[391906884,"Kikilo 2",null,"e`jbG{yrnGlC~@|ARlBAdBKfAUhCmAnD[|@[XOLUnA{ChBqDtBkChCyCdHmF"]]],
  ["piste:8bb0e15e-825f-4cd0-9667-ad19ccc39d44","gudauri","Soliko 1","medium",[[158744057,"Soliko 1","2A","qxibGeernGClA\\`FjAlFlB~EnBdHzCrJ|CxHjEpJ|CzFjB~@bCWtG|A|E\\`A]rFGjEv@x@TjFrEl@Nn@BlDk@hF?|Eq@xDyAfFoAZSPYf@}ECQ"]]],
  ["piste:8e64eb85-5104-45b2-a582-348394bc2519","gudauri","Kudebi 2","difficult",[[1483001620,"Kudebi 2",null,"mbkbGgzsnGO`DF`Ab@rAvDxHbA`BtAhCPXl@Z"]],{"others":[1235084637]}],
  ["piste:8fda9298-09b1-4eef-9079-d9659e29c89b","gudauri","Snow Park","easy",[[158744071,"Snow Park",null,"uekbGixrnG{@B]j@E`@`@zAj@|@nCrBvBrArFtJpNnSNLl@C"],[1259783830,"Snow Park",null,"}fkbGkxrnGDV\\z@dBzBrCdF"]]],
  ["piste:996978b2-c704-463e-9104-1ba368031e30","gudauri","Firni 1","medium",[[668794719,"Frini",null,"m}mbGm_qnGfCGz@O`CqBtCqBzAyArAe@|D_ArB~DpA`DrBbEbGj@zF_BnMb@zLlInEgB`G}FrDeDrCcDd@s@h@_@~ClB"]],{"peers":["piste:b5d9d7c4-7627-4d06-b522-8333098e36b3"]}],
  ["piste:a185713e-4f88-4998-aaa3-6b12a4c782d5","gudauri","Sadzele 3","difficult",[[170360768,"Sadzele 3",null,"axkbGqrsnGXjALxBp@zBd@n@\\rAT|AC|CNhAx@pBRz@RL\\IX_@Te@\\a@JAn@\\`@f@"],[1478541341,"Sadzele 3",null,"m}kbGu~snG^|A^vBjBlD"],[1478541342,"Sadzele 3",null,"cpmbGa`snG_B_AmK]q@[K_AbAuDrAmDtAkCpAsBxCoBjCeCn@_@h@KdEt@lCVrABjBOx@UvAo@zAMnBu@lBInAd@|BIr@Ll@p@|@j@v@Hz@j@"]]],
  ["piste:b21ae823-07ab-4514-9950-19d02844644d","gudauri","Tatra 1","medium",[[472374255,"Tatra 1",null,"kijbGahqnGFPt@d@FpA@dBr@rFfGvTt@tFfAlF|DjJfBlCdBhDlH|K|AhAjEr@dDZzBB`Dy@zE{CpIsErBUrGgBjQqFnAAzARlClAZj@M^QHQU"],[668794711,"Tatra 1",null,"_|fbG{eonGlD`E~@n@d@EPc@Ag@"]],{"peers":["piste:02a5247d-60b4-4e18-8354-b2ebc5a46f83"]}],
  ["piste:b5d9d7c4-7627-4d06-b522-8333098e36b3","gudauri","Firni 2","medium",[[668794719,"Frini",null,"m}mbGm_qnGfCGz@O`CqBtCqBzAyArAe@|D_ArB~DpA`DrBbEbGj@zF_BnMb@zLlInEgB`G}FrDeDrCcDd@s@h@_@~ClB"]],{"peers":["piste:996978b2-c704-463e-9104-1ba368031e30"]}],
  ["piste:bbf868cf-a806-4efa-aab4-15b4015e6c8f","gudauri","Goodaura 2","medium",[[158820418,"Goodaura 2",null,"{ehbGakqnGx@_@p@Iz@C`ALfA\\fLoCtAD~@NdAZlC|BjDbCpA\\rBm@~C_@lABh@TrGvFvAb@b@XBR[d@"],[668794725,"Goodaura 2",null,"}zfbGg{pnG^k@|A}At@Uj@oA\\wAj@{@"],[1259783831,"Goodaura 2",null,"wcgbGcjqnGj@jA|@fC`@t@t@b@ZF~ATxAD"],[1483001623,"Goodaura 2",null,"mjibGcgqnGlZV"]],{"components":[[158820418,1259783831,668794725],[1483001623]],"peers":["piste:6852d5ce-10da-4a7e-9da2-a1e220017428"]}],
  ["piste:cd157632-58b6-4210-bc0e-2aea734bd996","gudauri","Kobi 2","medium",[[668794718,"Kobi",null,"m}mbGm_qnGyCCmBXqEcA}Kq@gFcCcDgAaDWeHZ{DAqBIuAWiFsAyJsAqBBqAJwAZeDvBcCfAiJdDkAFqAMqBs@aCC[PK^"],[1259783835,"Kobi",null,"eynbGmbqnG_Aw@yB_E}A}A]cBiEiBYDAb@~@~FM`@"]],{"peers":["piste:1cc06adf-73f6-48fc-a310-7da8c5160f9c","piste:55e9d49c-276e-4355-ac91-810624d5e821"]}],
  ["piste:f7d32e9f-2a44-4398-8d23-bb8e17239a8d","gudauri","New Goodaura 1","medium",[[1217683224,"New Goodaura",null,"o~gbG}vrnGj@dAdBbBz@dAxAdCjC`Fr@|APj@Fh@HrFTjBf@bA~BjB"]]],
];

export const GUDAURI_REVIEWED = listedRegistry(lifts, pistes);
