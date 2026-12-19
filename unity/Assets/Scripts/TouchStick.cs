using UnityEngine;
using UnityEngine.EventSystems;

/// <summary>The left thumb's stick.</summary>
public class TouchStick : MonoBehaviour, IPointerDownHandler, IDragHandler, IPointerUpHandler
{
    public RectTransform Knob;
    RectTransform rt;
    void Awake() => rt = (RectTransform)transform;
    public void OnPointerDown(PointerEventData e) { GameInput.TouchUsed = true; OnDrag(e); }
    public void OnDrag(PointerEventData e)
    {
        RectTransformUtility.ScreenPointToLocalPointInRectangle(rt, e.position, e.pressEventCamera, out var lp);
        float r = rt.sizeDelta.x * 0.5f;
        var v = Vector2.ClampMagnitude(lp / r, 1);
        GameInput.TouchMove = v;
        Knob.anchoredPosition = v * r * 0.6f;
    }
    public void OnPointerUp(PointerEventData e) { GameInput.TouchMove = Vector2.zero; Knob.anchoredPosition = Vector2.zero; }
}
